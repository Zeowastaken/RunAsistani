// Rün Asistanı — tek dosyalık Windows uygulaması.
// Yerel sunucu + uygulama penceresi: arayüz dosyaları exe'nin içine gömülüdür; http://localhost:7777 üzerinden
// sunulur ve Edge/Chrome "--app" penceresinde açılır. League istemcisinden (LCU) rank okur, rün sayfası ve
// eşya seti yazar; OP.GG'nin herkese açık MCP servisinden gerçek maç istatistiklerini çeker.
// Derleme: build.bat (.NET Framework 4.x'in csc.exe'si; Windows 10/11'de hazır bulunur).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Rün Asistanı")]
[assembly: AssemblyDescription("League of Legends rün ve eşya asistanı")]
[assembly: AssemblyProduct("Rün Asistanı")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

class LcuMissingException : Exception
{
    public LcuMissingException() : base("League istemcisi açık değil.") { }
}

static class Program
{
    static int Port = 7777;
    const string PagePrefix = "RA: ";
    const string OpggUrl = "https://mcp-api.op.gg/mcp";
    const int OpggCacheHours = 6;
    const int PingTimeoutSeconds = 45;
    static readonly string[] OpggTools = { "lol_get_champion_analysis", "lol_get_lane_matchup_guide" };
    static readonly Regex RpcResult = new Regex("^\\{\"jsonrpc\":\"2.0\",\"id\":\\d+,\"result\"");

    static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RunAsistani");
    static readonly string OpggCacheDir = Path.Combine(DataDir, "opgg-cache");
    static readonly string ProfileDir = Path.Combine(DataDir, "WebProfile");
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

    static long lastPingTicks;
    static readonly object OpggLock = new object();
    static HttpClient http;
    static string opggSession;

    [STAThread]
    static void Main(string[] args)
    {
        // Geliştirme: "--port N --no-window" ile açık uygulamaya dokunmadan ikinci bir kopya denenebilir.
        bool noWindow = Array.IndexOf(args, "--no-window") >= 0;
        int pi = Array.IndexOf(args, "--port");
        if (pi >= 0 && pi + 1 < args.Length) Port = int.Parse(args[pi + 1]);

        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        ServicePointManager.Expect100Continue = false;

        var listener = new HttpListener();
        listener.Prefixes.Add("http://localhost:" + Port + "/");
        try { listener.Start(); }
        catch (HttpListenerException)
        {
            // Zaten açıksa sadece yeni bir pencere aç; port başka bir programdaysa söyle.
            if (IsOurServerRunning()) { OpenAppWindow(); return; }
            MessageBox.Show("Port " + Port + " başka bir program tarafından kullanılıyor.\n" +
                "O programı kapatıp Rün Asistanı'nı yeniden aç.", "Rün Asistanı",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        Directory.CreateDirectory(DataDir);
        http = new HttpClient { Timeout = TimeSpan.FromSeconds(45) };

        // İlk açılışta tarayıcı profili oluşturulurken sayfanın yüklenmesi uzun sürebilir: ek süre ver.
        Interlocked.Exchange(ref lastPingTicks, DateTime.UtcNow.AddSeconds(30).Ticks);
        var loop = new Thread(() =>
        {
            while (listener.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = listener.GetContext(); } catch { break; }
                ThreadPool.QueueUserWorkItem(_ => Handle(ctx));
            }
        });
        loop.IsBackground = true;
        loop.Start();

        if (noWindow) Thread.Sleep(Timeout.Infinite);
        OpenAppWindow();

        // Pencere açık olduğu sürece sayfa birkaç saniyede bir /api/ping atar; sinyal kesilince kapan.
        while ((DateTime.UtcNow - new DateTime(Interlocked.Read(ref lastPingTicks))).TotalSeconds < PingTimeoutSeconds)
            Thread.Sleep(1000);

        try { listener.Stop(); } catch { }
        KillAppBrowser();
    }

    // ---------- İstek yönlendirme ----------
    static void Handle(HttpListenerContext ctx)
    {
        try
        {
            string path = ctx.Request.Url.AbsolutePath, method = ctx.Request.HttpMethod;
            // Özel başlık zorunlu: başka sitelerin tarayıcı üzerinden yazma isteği atmasını engeller.
            bool authed = ctx.Request.Headers["X-RA"] == "1";
            if (path == "/api/ping")
            {
                Interlocked.Exchange(ref lastPingTicks, DateTime.UtcNow.Ticks);
                SendJson(ctx, 200, new Dictionary<string, object> { { "ok", true }, { "app", "run-asistani" } });
            }
            else if (path == "/api/rank" && method == "GET") HandleRank(ctx);
            else if (path == "/api/live" && method == "GET") HandleLive(ctx);
            else if (path == "/api/opgg" && method == "POST") { if (authed) HandleOpgg(ctx); else Forbidden(ctx); }
            else if (path == "/api/itemsets" && method == "GET") HandleGetItemSets(ctx);
            else if (path == "/api/itemsets" && method == "PUT") { if (authed) HandlePutItemSets(ctx); else Forbidden(ctx); }
            else if (path == "/api/runes" && method == "POST") { if (authed) HandleImportRunes(ctx); else Forbidden(ctx); }
            else if (method == "GET") HandleStatic(ctx);
            else SendJson(ctx, 405, Err("Desteklenmiyor"));
        }
        catch (Exception e)
        {
            try { SendJson(ctx, 500, Err(e.Message)); } catch { }
        }
    }

    // ---------- Yanıt yardımcıları ----------
    static void SendBytes(HttpListenerContext ctx, int status, byte[] bytes, string type)
    {
        var res = ctx.Response;
        res.StatusCode = status;
        res.ContentType = type;
        res.Headers.Add("Cache-Control", "no-store");
        res.ContentLength64 = bytes.Length;
        res.OutputStream.Write(bytes, 0, bytes.Length);
        res.OutputStream.Close();
    }

    static void SendRawJson(HttpListenerContext ctx, int status, string json)
    {
        SendBytes(ctx, status, Utf8.GetBytes(json), "application/json; charset=utf-8");
    }

    static void SendJson(HttpListenerContext ctx, int status, object obj)
    {
        SendRawJson(ctx, status, Json.Serialize(obj));
    }

    static Dictionary<string, object> Err(string msg)
    {
        return new Dictionary<string, object> { { "ok", false }, { "error", msg } };
    }

    static void Forbidden(HttpListenerContext ctx) { SendJson(ctx, 403, Err("Yetkisiz")); }

    static string ReadBody(HttpListenerContext ctx)
    {
        using (var r = new StreamReader(ctx.Request.InputStream, Encoding.UTF8)) return r.ReadToEnd();
    }

    // İç içe sözlüklerde güvenli gezinme: Get(o, "a", "b") == o["a"]["b"] ya da null.
    static object Get(object o, params string[] keys)
    {
        foreach (var k in keys)
        {
            var d = o as Dictionary<string, object>;
            if (d == null || !d.TryGetValue(k, out o)) return null;
        }
        return o;
    }

    static string Str(object o, params string[] keys)
    {
        var v = Get(o, keys);
        return v == null ? "" : Convert.ToString(v);
    }

    // ---------- League istemcisi (LCU) ----------
    static string[] GetLcuAuth()
    {
        string cmd = null, exe = null;
        bool running = false;
        try
        {
            using (var s = new ManagementObjectSearcher(
                "SELECT CommandLine, ExecutablePath FROM Win32_Process WHERE Name='LeagueClientUx.exe'"))
            {
                foreach (ManagementObject o in s.Get())
                {
                    running = true;
                    cmd = o["CommandLine"] as string;
                    exe = o["ExecutablePath"] as string;
                    break;
                }
            }
        }
        catch { running = Process.GetProcessesByName("LeagueClientUx").Length > 0; }
        if (!running) return null;

        if (cmd != null)
        {
            var p = Regex.Match(cmd, @"--app-port=(\d+)");
            var t = Regex.Match(cmd, @"--remoting-auth-token=([\w-]+)");
            if (p.Success && t.Success) return new[] { p.Groups[1].Value, t.Groups[1].Value };
        }
        var dirs = new List<string>();
        if (exe != null) dirs.Add(Path.GetDirectoryName(exe));
        dirs.Add(@"C:\Riot Games\League of Legends");
        dirs.Add(@"D:\Riot Games\League of Legends");
        foreach (var d in dirs)
        {
            var f = Path.Combine(d, "lockfile");
            if (!File.Exists(f)) continue;
            string text;
            using (var fs = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            using (var r = new StreamReader(fs)) text = r.ReadToEnd();
            var parts = text.Split(':');
            if (parts.Length >= 4) return new[] { parts[2], parts[3] };
        }
        return null;
    }

    // Bağlantı bilgisi önbellekte tutulur (canlı takip sık sorar); istemci yeniden başlarsa yenilenir.
    static volatile string[] lcuAuth;

    static string Lcu(string method, string path, string body = null)
    {
        var cached = lcuAuth;
        if (cached != null)
        {
            try { return LcuSend(cached, method, path, body); }
            catch (WebException e)
            {
                var resp = e.Response as HttpWebResponse;
                bool stale = e.Status == WebExceptionStatus.ConnectFailure ||
                    (resp != null && resp.StatusCode == HttpStatusCode.Unauthorized);
                if (!stale) throw;
                lcuAuth = null;
            }
        }
        var auth = GetLcuAuth();
        if (auth == null) throw new LcuMissingException();
        var text = LcuSend(auth, method, path, body);
        lcuAuth = auth;
        return text;
    }

    static string LcuSend(string[] auth, string method, string path, string body)
    {
        var req = (HttpWebRequest)WebRequest.Create("https://127.0.0.1:" + auth[0] + path);
        req.Method = method;
        req.Accept = "application/json";
        req.Timeout = 15000;
        req.Headers["Authorization"] = "Basic " + Convert.ToBase64String(Encoding.ASCII.GetBytes("riot:" + auth[1]));
        // LCU kendinden imzalı sertifika kullanır; doğrulama yalnızca bu yerel istek için atlanır.
        req.ServerCertificateValidationCallback = delegate { return true; };
        if (body != null)
        {
            var b = Utf8.GetBytes(body);
            req.ContentType = "application/json; charset=utf-8";
            req.ContentLength = b.Length;
            using (var st = req.GetRequestStream()) st.Write(b, 0, b.Length);
        }
        using (var resp = (HttpWebResponse)req.GetResponse())
        using (var r = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            return r.ReadToEnd();
    }

    static object LcuJson(string method, string path)
    {
        var text = Lcu(method, path);
        return string.IsNullOrEmpty(text) ? null : Json.DeserializeObject(text);
    }

    static string LcuErrorText(Exception e)
    {
        if (e is LcuMissingException) return e.Message;
        return "İstemciye bağlanılamadı: " + e.Message;
    }

    static Dictionary<string, object> QueueRank(object q)
    {
        var tier = Str(q, "tier");
        if (tier == "" || tier == "NONE") return null;
        return new Dictionary<string, object> {
            { "tier", tier }, { "division", Get(q, "division") }, { "lp", Get(q, "leaguePoints") },
            { "wins", Get(q, "wins") }, { "losses", Get(q, "losses") },
        };
    }

    static void HandleRank(HttpListenerContext ctx)
    {
        object s, r;
        try
        {
            s = LcuJson("GET", "/lol-summoner/v1/current-summoner");
            r = LcuJson("GET", "/lol-ranked/v1/current-ranked-stats");
        }
        catch (Exception e) { SendJson(ctx, 200, Err(LcuErrorText(e))); return; }

        var name = Str(s, "gameName") != "" ? Str(s, "gameName") + "#" + Str(s, "tagLine") : Str(s, "displayName");
        // Lobi/şampiyon seçimi/maç sırasında kuyruk kimliği (lobide değilse yok)
        object queueId = null;
        try { queueId = Get(LcuJson("GET", "/lol-gameflow/v1/session"), "gameData", "queue", "id"); } catch { }
        if (queueId == null || Convert.ToInt64(queueId) <= 0)
        {
            try { queueId = Get(LcuJson("GET", "/lol-lobby/v2/lobby"), "gameConfig", "queueId"); } catch { }
        }
        SendJson(ctx, 200, new Dictionary<string, object> {
            { "ok", true }, { "queueId", queueId }, { "name", name },
            { "solo", QueueRank(Get(r, "queueMap", "RANKED_SOLO_5x5")) },
            { "flex", QueueRank(Get(r, "queueMap", "RANKED_FLEX_SR")) },
        });
    }

    // Canlı durum: oyun modu, atanan koridor ve seçilen şampiyon (salt okunur; istemcide hiçbir şey seçmez).
    static void HandleLive(HttpListenerContext ctx)
    {
        try
        {
            var phase = Convert.ToString(LcuJson("GET", "/lol-gameflow/v1/gameflow-phase"));
            var res = new Dictionary<string, object> { { "ok", true }, { "phase", phase } };
            bool select = phase == "ChampSelect";
            bool inGame = phase == "GameStart" || phase == "InProgress" || phase == "Reconnect";
            if (select || inGame)
            {
                var data = Get(LcuJson("GET", "/lol-gameflow/v1/session"), "gameData");
                res["queueId"] = Get(data, "queue", "id");
                res["gameMode"] = Str(data, "queue", "gameMode");
                res["mapId"] = Get(data, "queue", "mapId");
                if (select) ReadChampSelect(LcuJson("GET", "/lol-champ-select/v1/session"), res);
                else ReadInGame(data, res);
            }
            SendJson(ctx, 200, res);
        }
        catch (Exception e) { SendJson(ctx, 200, Err(LcuErrorText(e))); }
    }

    static int Int(object o, params string[] keys)
    {
        var v = Get(o, keys);
        return v == null ? 0 : Convert.ToInt32(v);
    }

    // Takımın görünen şampiyonları (henüz açılmayanlar 0'dır, atlanır).
    static List<int> ChampionIds(object team)
    {
        var ids = new List<int>();
        foreach (var m in team as object[] ?? new object[0])
            if (Int(m, "championId") > 0) ids.Add(Int(m, "championId"));
        return ids;
    }

    static void ReadChampSelect(object s, Dictionary<string, object> res)
    {
        res["enemies"] = ChampionIds(Get(s, "theirTeam"));
        int cell = Get(s, "localPlayerCellId") == null ? -1 : Int(s, "localPlayerCellId");
        foreach (var m in Get(s, "myTeam") as object[] ?? new object[0])
        {
            if (Int(m, "cellId") != cell) continue;
            int champ = Int(m, "championId");
            bool hasPick = false, done = false;
            foreach (var group in Get(s, "actions") as object[] ?? new object[0])
                foreach (var a in group as object[] ?? new object[0])
                    if (Int(a, "actorCellId") == cell && Str(a, "type") == "pick")
                    {
                        hasPick = true;
                        if (Equals(Get(a, "completed"), true)) done = true;
                    }
            res["position"] = Str(m, "assignedPosition").ToLowerInvariant();
            res["championId"] = champ > 0 ? champ : Int(m, "championPickIntent"); // kilitlemeden önce: üzerine gelinen şampiyon
            res["locked"] = champ > 0 && (done || !hasPick);
        }
    }

    static void ReadInGame(object data, Dictionary<string, object> res)
    {
        var puuid = Str(LcuJson("GET", "/lol-summoner/v1/current-summoner"), "puuid");
        foreach (var team in new[] { "teamOne", "teamTwo" })
            foreach (var m in Get(data, team) as object[] ?? new object[0])
            {
                if (puuid == "" || Str(m, "puuid") != puuid) continue;
                res["position"] = Str(m, "selectedPosition").ToLowerInvariant();
                res["championId"] = Int(m, "championId");
                res["locked"] = true;
                res["enemies"] = ChampionIds(Get(data, team == "teamOne" ? "teamTwo" : "teamOne"));
            }
    }

    // Eşya setleri: JSON ham metin olarak taşınır; birleştirme arayüzde yapılır,
    // sunucu sadece okur/yazar ve yazmadan önce yedek alır.
    static string ItemSetsPath()
    {
        return "/lol-item-sets/v1/item-sets/" + Str(LcuJson("GET", "/lol-summoner/v1/current-summoner"), "summonerId") + "/sets";
    }

    static void HandleGetItemSets(HttpListenerContext ctx)
    {
        try { SendRawJson(ctx, 200, "{\"ok\":true,\"data\":" + Lcu("GET", ItemSetsPath()) + "}"); }
        catch (Exception e) { SendJson(ctx, 200, Err(LcuErrorText(e))); }
    }

    static void HandlePutItemSets(HttpListenerContext ctx)
    {
        var body = ReadBody(ctx);
        try
        {
            var path = ItemSetsPath();
            File.WriteAllText(Path.Combine(DataDir, "esya-setleri-yedek.json"), Lcu("GET", path), Utf8);
            Lcu("PUT", path, body);
            SendJson(ctx, 200, new Dictionary<string, object> { { "ok", true } });
        }
        catch (Exception e) { SendJson(ctx, 200, Err(LcuErrorText(e))); }
    }

    static void HandleImportRunes(HttpListenerContext ctx)
    {
        var page = Json.DeserializeObject(ReadBody(ctx));
        try
        {
            // Yalnızca bu uygulamanın daha önce oluşturduğu sayfaları sil.
            var pages = LcuJson("GET", "/lol-perks/v1/pages") as object[];
            if (pages != null)
            {
                foreach (var p in pages)
                {
                    if (Str(p, "name").StartsWith(PagePrefix) && Equals(Get(p, "isDeletable"), true))
                        Lcu("DELETE", "/lol-perks/v1/pages/" + Str(p, "id"));
                }
            }
            var perks = new List<int>();
            foreach (var id in (object[])Get(page, "selectedPerkIds")) perks.Add(Convert.ToInt32(id));
            var body = Json.Serialize(new Dictionary<string, object> {
                { "name", PagePrefix + Str(page, "name") },
                { "primaryStyleId", Convert.ToInt32(Get(page, "primaryStyleId")) },
                { "subStyleId", Convert.ToInt32(Get(page, "subStyleId")) },
                { "selectedPerkIds", perks }, { "current", true },
            });
            Lcu("POST", "/lol-perks/v1/pages", body);
            SendJson(ctx, 200, new Dictionary<string, object> { { "ok", true } });
        }
        catch (Exception e)
        {
            var msg = e is LcuMissingException ? e.Message
                : e.Message.Contains("400") ? "İstemci sayfayı reddetti; rün sayfası sınırın dolmuş olabilir. Bir sayfayı silip tekrar dene."
                : e.Message;
            SendJson(ctx, 200, Err(msg));
        }
    }

    // ---------- OP.GG (herkese açık MCP servisi: gerçek maç istatistiklerinden build/rün) ----------
    static HttpRequestMessage OpggRequest(string json)
    {
        var m = new HttpRequestMessage(HttpMethod.Post, OpggUrl);
        m.Content = new StringContent(json, Encoding.UTF8, "application/json");
        m.Headers.TryAddWithoutValidation("Accept", "application/json, text/event-stream");
        if (opggSession != null) m.Headers.TryAddWithoutValidation("Mcp-Session-Id", opggSession);
        return m;
    }

    static string ReadOpgg(HttpResponseMessage resp)
    {
        var text = Utf8.GetString(resp.Content.ReadAsByteArrayAsync().Result);
        // Streamable HTTP yanıtı SSE olarak da gelebilir: "data: {...}" satırını al
        var m = Regex.Match(text, "(?m)^data: (.+)$");
        return m.Success ? m.Groups[1].Value.TrimEnd('\r') : text;
    }

    // MCP oturumu bir kez açılır ve sonraki çağrılarda yeniden kullanılır.
    static void InitOpgg()
    {
        opggSession = null;
        var resp = http.SendAsync(OpggRequest("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":" +
            "{\"protocolVersion\":\"2025-03-26\",\"capabilities\":{},\"clientInfo\":{\"name\":\"run-asistani\",\"version\":\"1.0\"}}}")).Result;
        IEnumerable<string> vals;
        if (resp.Headers.TryGetValues("Mcp-Session-Id", out vals)) foreach (var v in vals) { opggSession = v; break; }
        http.SendAsync(OpggRequest("{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}")).Wait();
    }

    // Birden çok aracı AYNI ANDA çağırır (her biri OP.GG'de birkaç saniye sürüyor).
    static string[] OpggParallel(List<string[]> calls)
    {
        if (opggSession == null) InitOpgg();
        for (int attempt = 0; ; attempt++)
        {
            var tasks = new Task<HttpResponseMessage>[calls.Count];
            for (int i = 0; i < calls.Count; i++)
            {
                var body = "{\"jsonrpc\":\"2.0\",\"id\":" + (i + 2) + ",\"method\":\"tools/call\",\"params\":{\"name\":\"" +
                    calls[i][0] + "\",\"arguments\":" + calls[i][1] + "}}";
                tasks[i] = http.SendAsync(OpggRequest(body));
            }
            try { Task.WaitAll(tasks); } catch { }
            bool expired = false;
            foreach (var t in tasks)
                if (t.Status == TaskStatus.RanToCompletion && ((int)t.Result.StatusCode == 400 || (int)t.Result.StatusCode == 404)) expired = true;
            if (expired && attempt == 0) { InitOpgg(); continue; } // oturum süresi dolmuş: yenile ve tekrar dene
            var outp = new string[tasks.Length];
            for (int i = 0; i < tasks.Length; i++)
                outp[i] = tasks[i].Status == TaskStatus.RanToCompletion ? ReadOpgg(tasks[i].Result) : null;
            return outp;
        }
    }

    static string OpggCacheFile(string tool, string args)
    {
        using (var sha = SHA1.Create())
        {
            var hash = sha.ComputeHash(Utf8.GetBytes(tool + "|" + args));
            var sb = new StringBuilder();
            foreach (var b in hash) sb.Append(b.ToString("x2"));
            return Path.Combine(OpggCacheDir, sb + ".json");
        }
    }

    static void HandleOpgg(HttpListenerContext ctx)
    {
        var req = Json.DeserializeObject(ReadBody(ctx));
        var calls = Get(req, "calls") as object[] ?? new object[0];
        bool nocache = Equals(Get(req, "nocache"), true);
        foreach (var c in calls)
            if (Array.IndexOf(OpggTools, Str(c, "tool")) < 0) { SendJson(ctx, 400, Err("Geçersiz araç")); return; }

        // Aynı anda gelen istekler (ön yükleme + asıl istek) sırayla işlenir; ikincisi önbellekten yararlanır.
        lock (OpggLock)
        {
            Directory.CreateDirectory(OpggCacheDir);
            var results = new string[calls.Length];
            var todo = new List<int>();
            for (int k = 0; k < calls.Length; k++)
            {
                var file = OpggCacheFile(Str(calls[k], "tool"), Str(calls[k], "args"));
                if (!nocache && File.Exists(file) && (DateTime.Now - File.GetLastWriteTime(file)).TotalHours < OpggCacheHours)
                {
                    var cached = File.ReadAllText(file, Encoding.UTF8);
                    if (RpcResult.IsMatch(cached)) { results[k] = cached; continue; }
                }
                todo.Add(k);
            }
            if (todo.Count > 0)
            {
                var list = new List<string[]>();
                foreach (var k in todo) list.Add(new[] { Str(calls[k], "tool"), Str(calls[k], "args") });
                string[] texts = new string[todo.Count];
                try { texts = OpggParallel(list); } catch { }
                for (int j = 0; j < todo.Count; j++)
                {
                    int k = todo[j];
                    var file = OpggCacheFile(list[j][0], list[j][1]);
                    var text = texts[j];
                    if (text != null && !RpcResult.IsMatch(text)) text = null; // hata/bozuk yanıt önbelleğe girmez
                    if (text != null) File.WriteAllText(file, text, Utf8);
                    else if (File.Exists(file)) text = File.ReadAllText(file, Encoding.UTF8); // ulaşılamadı: eski önbellek
                    results[k] = text;
                }
            }
            // MCP JSON-RPC yanıtları olduğu gibi döner (ulaşılamayanlar null); ayrıştırma arayüzde yapılır.
            var sb = new StringBuilder("{\"ok\":true,\"results\":[");
            for (int k = 0; k < results.Length; k++) { if (k > 0) sb.Append(','); sb.Append(results[k] ?? "null"); }
            SendRawJson(ctx, 200, sb.Append("]}").ToString());
        }
    }

    // ---------- Gömülü arayüz dosyaları ----------
    static readonly Dictionary<string, string> Mime = new Dictionary<string, string> {
        { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".js", "application/javascript; charset=utf-8" }, { ".png", "image/png" },
        { ".svg", "image/svg+xml" }, { ".ico", "image/x-icon" },
    };

    static void HandleStatic(HttpListenerContext ctx)
    {
        var rel = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath).TrimStart('/');
        if (rel == "") rel = "index.html";
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("public/" + rel))
        {
            if (s == null) { SendBytes(ctx, 404, Utf8.GetBytes("Bulunamadı"), "text/plain; charset=utf-8"); return; }
            var ms = new MemoryStream();
            s.CopyTo(ms);
            string type;
            if (!Mime.TryGetValue(Path.GetExtension(rel).ToLowerInvariant(), out type)) type = "application/octet-stream";
            SendBytes(ctx, 200, ms.ToArray(), type);
        }
    }

    // ---------- Uygulama penceresi ----------
    static bool IsOurServerRunning()
    {
        try
        {
            using (var wc = new WebClient())
                return wc.DownloadString("http://localhost:" + Port + "/api/ping").Contains("run-asistani");
        }
        catch { return false; }
    }

    // Edge/Chrome'u adres çubuksuz "--app" modunda, uygulamaya ayrılmış profille açar.
    static void OpenAppWindow()
    {
        var url = "http://localhost:" + Port + "/";
        var pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        var pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var candidates = new[] {
            Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(local, @"Google\Chrome\Application\chrome.exe"),
        };
        foreach (var exe in candidates)
        {
            if (!File.Exists(exe)) continue;
            Process.Start(exe, "--app=" + url + " --user-data-dir=\"" + ProfileDir + "\" --window-size=1280,880" +
                " --no-first-run --no-default-browser-check --disable-background-timer-throttling --disable-renderer-backgrounding");
            return;
        }
        Process.Start(url); // ikisi de yoksa varsayılan tarayıcı
    }

    // Uygulamaya ayrılmış tarayıcı profilinin arka planda kalan süreçlerini kapat.
    static void KillAppBrowser()
    {
        try
        {
            using (var s = new ManagementObjectSearcher(
                "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedge.exe' OR Name='chrome.exe'"))
            {
                foreach (ManagementObject o in s.Get())
                {
                    var cmd = o["CommandLine"] as string;
                    if (cmd == null || cmd.IndexOf(ProfileDir, StringComparison.OrdinalIgnoreCase) < 0) continue;
                    try { Process.GetProcessById(Convert.ToInt32(o["ProcessId"])).Kill(); } catch { }
                }
            }
        }
        catch { }
    }
}
