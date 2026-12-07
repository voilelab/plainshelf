cask "plainshelf" do
  version "0.16.2"
  sha256 "97ef58cf5149d0fb419a1c6254ee8a92aa11b68c1550deab877b9906141163bf"

  url "https://github.com/voilelab/plainshelf/releases/download/v#{version}/plainshelf-desktop_v#{version}_darwin_arm64.zip"
  name "PlainShelf"
  desc "Local-first personal reading library for plain text books"
  homepage "https://github.com/voilelab/plainshelf"

  depends_on arch: :arm64
  depends_on macos: :ventura
  # Bring in the standalone reader as a cask dependency. The desktop app's
  # "read" action shells out to it (open -n -a PlainShelfReader), so installing
  # plainshelf must also install bookpkg-reader. The reader is deliberately not
  # bundled inside PlainShelf.app; it ships as its own cask.
  depends_on cask: "voilelab/plainshelf/bookpkg-reader"

  app "PlainShelf.app"

  postflight_steps do
    run "/usr/bin/xattr",
        args: ["-dr", "com.apple.quarantine", "{{appdir}}/PlainShelf.app"]
  end

  uninstall quit: "com.voilelab.plainshelf"

  zap trash: [
    "~/Library/Application Support/PlainShelf",
    "~/Library/Caches/PlainShelf",
    "~/Library/WebKit/com.voilelab.plainshelf",
    "~/Library/Caches/com.voilelab.plainshelf",
    "~/Library/HTTPStorages/com.voilelab.plainshelf",
    "~/Library/Preferences/com.voilelab.plainshelf.plist",
    "~/Library/Saved Application State/com.voilelab.plainshelf.savedState",
    "~/Library/WebKit/com.wails.plainshelf",
    "~/Library/Caches/com.wails.plainshelf",
    "~/Library/HTTPStorages/com.wails.plainshelf",
    "~/Library/Preferences/com.wails.plainshelf.plist",
    "~/Library/Saved Application State/com.wails.plainshelf.savedState",
  ]
end
