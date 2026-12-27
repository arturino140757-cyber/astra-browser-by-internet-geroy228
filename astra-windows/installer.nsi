; Окно установщика «Астры». Саму работу делает AstraCore.exe (main.go).
Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
Name "Астра"
OutFile "AstraSetup.exe"
InstallDir "$LOCALAPPDATA\Astra"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
BrandingText "Астра 1.0"
VIProductVersion 1.0.0.0
VIAddVersionKey /LANG=1049 ProductName "Астра"
VIAddVersionKey /LANG=1049 FileDescription "Установка браузера Астра"
VIAddVersionKey /LANG=1049 FileVersion "1.0.0"
VIAddVersionKey /LANG=1049 LegalCopyright ""

!define MUI_ICON core\astra\branding\astra.ico
!define MUI_UNICON core\astra\branding\astra.ico
!define MUI_WELCOMEFINISHPAGE_BITMAP side.bmp
!define MUI_WELCOMEPAGE_TITLE "Установка браузера «Астра»"
!define MUI_WELCOMEPAGE_TEXT "Программа установит браузер на этот компьютер. Права администратора не нужны.$\r$\n$\r$\nFirefox и Tor скачаются с официальных сайтов, поэтому нужен интернет. Обычный Firefox, если он у вас есть, останется без изменений.$\r$\n$\r$\nЕсли «Астра» уже открыта, закройте её и нажмите «Установить»."
!define MUI_FINISHPAGE_TITLE "«Астра» установлена"
!define MUI_FINISHPAGE_TEXT "Ярлык лежит на рабочем столе и в меню «Пуск»."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION Launch
!define MUI_FINISHPAGE_RUN_TEXT "Запустить «Астру»"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

; Запускает рабочую часть без чёрного окна и показывает её ход. В стеке: параметры.
!macro RunCore un
Function ${un}RunCore
  Exch $0
  InitPluginsDir
  Delete "$PLUGINSDIR\status.ini"
  System::Call '*(i 68, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0) p .r1'
  System::Call '*(p 0, p 0, i 0, i 0) p .r2'
  StrCpy $7 '"$PLUGINSDIR\AstraCore.exe" -quiet -status "$PLUGINSDIR\status.ini" $0'
  System::Call 'kernel32::CreateProcessW(p 0, w r7, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p r1, p r2) i .r3'
  System::Call '*$2(p .r4, p .r5)'
  System::Free $1
  System::Free $2
  ${If} $3 = 0
    MessageBox MB_ICONSTOP "Не удалось запустить установку. Возможно, её остановил антивирус." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  StrCpy $6 ""
  FindWindow $8 "#32770" "" $HWNDPARENT
  GetDlgItem $8 $8 1004
  ${Do}
    System::Call 'kernel32::WaitForSingleObject(p r4, i 250) i .r3'
    ReadINIStr $7 "$PLUGINSDIR\status.ini" s text
    ${If} $7 != ""
    ${AndIf} $7 != $6
      StrCpy $6 $7
      DetailPrint $7
    ${EndIf}
    ReadINIStr $7 "$PLUGINSDIR\status.ini" s percent
    ${If} $7 != ""
      IntOp $7 $7 * 300
      SendMessage $8 ${PBM_SETPOS} $7 0
    ${EndIf}
  ${LoopUntil} $3 <> 258
  System::Call 'kernel32::GetExitCodeProcess(p r4, *i .r3)'
  System::Call 'kernel32::CloseHandle(p r4)'
  System::Call 'kernel32::CloseHandle(p r5)'
  ${If} $3 <> 0
    ReadINIStr $7 "$PLUGINSDIR\status.ini" s error
    MessageBox MB_ICONSTOP "Не получилось: $7$\r$\n$\r$\nПроверьте интернет и попробуйте ещё раз." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  ReadINIStr $7 "$PLUGINSDIR\status.ini" s warning
  ${If} $7 != ""
    MessageBox MB_ICONEXCLAMATION $7 /SD IDOK
  ${EndIf}
  Pop $0
FunctionEnd
!macroend
!insertmacro RunCore ""
!insertmacro RunCore "un."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Нужна 64-битная Windows 10 или 11." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Function Launch
  Exec '"$INSTDIR\app\firefox.exe" -profile "$INSTDIR\profile"'
FunctionEnd

Section
  InitPluginsDir
  File "/oname=$PLUGINSDIR\AstraCore.exe" AstraCore.exe
  ; Для проверки без сети: ASTRA_ARGS=-firefox файл -tor файл
  ReadEnvStr $9 ASTRA_ARGS
  Push $9
  Call RunCore
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section Uninstall
  InitPluginsDir
  CopyFiles /SILENT "$LOCALAPPDATA\Astra\AstraCore.exe" "$PLUGINSDIR\AstraCore.exe"
  Push "-uninstall"
  Call un.RunCore
  Delete "$LOCALAPPDATA\Astra\AstraCore.exe"
  Delete "$LOCALAPPDATA\Astra\Uninstall.exe"
  DetailPrint "Закладки и настройки остались в папке $LOCALAPPDATA\Astra\profile"
SectionEnd
