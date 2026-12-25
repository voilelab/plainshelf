#!/bin/bash
set -eu
cp .github/macos-close-check/driver.go.txt desktop/zz_check.go
perl -0pi -e 's|URL:                   "/",|URL: os.Getenv("PS_TEST_URL"),|; s|\t"log"\n|\t"log"\n\t"os"\n|; s|assetMiddleware\(frontend.WebFS, app.GetAPIHandler\)|checkMiddleware(assetMiddleware(frontend.WebFS, app.GetAPIHandler))|; s|(\tapp.watchLANShare\(\)\n)|$1\tstartCheck(native)\n|' desktop/main.go
grep -c 'PS_TEST_URL\|checkMiddleware\|startCheck\|"os"' desktop/main.go | grep -qx 4
