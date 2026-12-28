@echo off
rem Run Asistani: public\ klasorunu exe'nin icine gomerek dist\RunAsistani.exe uretir.
rem .NET Framework 4.x'in csc.exe'si Windows 10/11'de hazir bulunur; ek kurulum gerekmez.
setlocal
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist dist mkdir dist
set RES=
for %%f in (public\*) do call set RES=%%RES%% /resource:"public\%%~nxf",public/%%~nxf
"%CSC%" /nologo /target:winexe /optimize+ /out:dist\RunAsistani.new.exe /win32icon:icon.ico ^
  /reference:System.Management.dll /reference:System.Net.Http.dll ^
  /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll ^
  %RES% src\Program.cs
if errorlevel 1 (echo DERLEME BASARISIZ & exit /b 1)
rem Uygulama acikken exe ustune yazilamaz ama adi degistirilebilir: eskisi kenara alinir, kapaninca silinebilir.
del /q dist\RunAsistani.old.exe 2>nul
if exist dist\RunAsistani.exe move /y dist\RunAsistani.exe dist\RunAsistani.old.exe >nul
move /y dist\RunAsistani.new.exe dist\RunAsistani.exe >nul
if errorlevel 1 (echo EXE YERINE KONAMADI & exit /b 1)
del /q dist\RunAsistani.old.exe 2>nul
echo Olusturuldu: dist\RunAsistani.exe
