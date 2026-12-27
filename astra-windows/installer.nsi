; Установщик «Астры»: весь браузер внутри одного файла.
Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!include FileFunc.nsh
Name "Астра"
OutFile "AstraSetup.exe"
InstallDir "$LOCALAPPDATA\Programs\Astra"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Астра ${VERSION} · автор ${AUTHOR}"
VIProductVersion ${VERSION}.0.0
VIAddVersionKey /LANG=1049 ProductName "Астра"
VIAddVersionKey /LANG=1049 FileDescription "Установка браузера Астра"
VIAddVersionKey /LANG=1049 FileVersion "${VERSION}"
VIAddVersionKey /LANG=1049 LegalCopyright "${AUTHOR}"
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\AstraBrowser"
!define CLIENT "Software\Clients\StartMenuInternet\Astra"
!define SHCNE_ASSOCCHANGED 0x08000000

!define MUI_ICON ..\astra-browser\core\astra\branding\astra.ico
!define MUI_UNICON ..\astra-browser\core\astra\branding\astra.ico
!define MUI_WELCOMEFINISHPAGE_BITMAP side.bmp
!define MUI_WELCOMEPAGE_TITLE "Установка браузера «Астра»"
!define MUI_WELCOMEPAGE_TEXT "Программа установит браузер «Астра» на этот компьютер. Права администратора и интернет не нужны.$\r$\n$\r$\nЕсли «Астра» уже открыта, закройте её и нажмите «Установить»."
!define MUI_FINISHPAGE_TITLE "«Астра» установлена"
!define MUI_FINISHPAGE_TEXT "Ярлык лежит на рабочем столе и в меню «Пуск»."
!define MUI_FINISHPAGE_RUN "$INSTDIR\astra.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить «Астру»"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Нужна 64-битная Windows 10 или 11." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

; Открытый браузер держит свой файл: пока его не закрыли, менять ничего нельзя.
!macro WaitClosed
  ${If} ${FileExists} "$INSTDIR\astra.exe"
    ${Do}
      ClearErrors
      FileOpen $0 "$INSTDIR\astra.exe" a
      ${IfNot} ${Errors}
        FileClose $0
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Закройте все окна «Астры» и нажмите «Повтор»." /SD IDCANCEL IDRETRY +3
      SetErrorLevel 2
      Abort
    ${Loop}
  ${EndIf}
!macroend

Section
  !insertmacro WaitClosed
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r dist\*.*
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Астра.lnk" "$INSTDIR\astra.exe"
  CreateShortcut "$SMPROGRAMS\Астра.lnk" "$INSTDIR\astra.exe"

  ; Первая версия «Астры» ставилась поверх Firefox в другую папку. Её программу убираем, профиль не трогаем.
  RMDir /r "$LOCALAPPDATA\Astra\app"
  Delete "$LOCALAPPDATA\Astra\AstraCore.exe"
  Delete "$LOCALAPPDATA\Astra\AstraSetup.exe"
  Delete "$LOCALAPPDATA\Astra\Uninstall.exe"

  WriteRegStr HKCU "${UNINST}" DisplayName "Астра"
  WriteRegStr HKCU "${UNINST}" DisplayVersion "${VERSION} (${ENGINE})"
  WriteRegStr HKCU "${UNINST}" Publisher "${AUTHOR}"
  WriteRegStr HKCU "${UNINST}" DisplayIcon "$INSTDIR\astra.exe"
  WriteRegStr HKCU "${UNINST}" InstallLocation "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINST}" NoModify 1
  WriteRegDWORD HKCU "${UNINST}" NoRepair 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINST}" EstimatedSize $0

  ; Чтобы «Астру» можно было выбрать браузером по умолчанию в параметрах Windows.
  WriteRegStr HKCU "Software\Classes\AstraHTML" "" "Страница Астры"
  WriteRegStr HKCU "Software\Classes\AstraHTML\DefaultIcon" "" "$INSTDIR\astra.exe,0"
  WriteRegStr HKCU "Software\Classes\AstraHTML\shell\open\command" "" '"$INSTDIR\astra.exe" -osint -url "%1"'
  WriteRegStr HKCU "${CLIENT}" "" "Астра"
  WriteRegStr HKCU "${CLIENT}\DefaultIcon" "" "$INSTDIR\astra.exe,0"
  WriteRegStr HKCU "${CLIENT}\shell\open\command" "" '"$INSTDIR\astra.exe"'
  WriteRegStr HKCU "${CLIENT}\Capabilities" ApplicationName "Астра"
  WriteRegStr HKCU "${CLIENT}\Capabilities" ApplicationIcon "$INSTDIR\astra.exe,0"
  WriteRegStr HKCU "${CLIENT}\Capabilities" ApplicationDescription "Браузер с живыми обоями и темами"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" http AstraHTML
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" https AstraHTML
  WriteRegStr HKCU "${CLIENT}\Capabilities\FileAssociations" .html AstraHTML
  WriteRegStr HKCU "${CLIENT}\Capabilities\FileAssociations" .htm AstraHTML
  WriteRegStr HKCU "Software\RegisteredApplications" "Astra" "${CLIENT}\Capabilities"
  System::Call 'shell32::SHChangeNotify(i ${SHCNE_ASSOCCHANGED}, i 0, p 0, p 0)'
SectionEnd

Section Uninstall
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Astra"
  !insertmacro WaitClosed
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\Астра.lnk"
  Delete "$SMPROGRAMS\Астра.lnk"
  DeleteRegKey HKCU "${UNINST}"
  DeleteRegKey HKCU "${CLIENT}"
  DeleteRegKey HKCU "Software\Classes\AstraHTML"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Astra"
  System::Call 'shell32::SHChangeNotify(i ${SHCNE_ASSOCCHANGED}, i 0, p 0, p 0)'
  DetailPrint "Закладки и настройки остались в папке $APPDATA\Astra"
SectionEnd
