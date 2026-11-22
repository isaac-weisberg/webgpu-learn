@echo off

npx tsc
copy /Y .\src\index.html .\build\index.html
start "" ".\build\index.html"