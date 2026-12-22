@echo off
rem Opens OASIS full screen in its own window (Microsoft Edge app mode). No install needed.
rem If nothing happens, just double-click OASIS.html instead.
set "P=%~dp0OASIS.html"
set "P=%P:\=/%"
start "" msedge --new-window --start-fullscreen --app="file:///%P%"
