const en = {
  mobileQR: {
    scan: 'Scan a LAN share QR code',
    pasteLabel: 'Or paste the share text copied on the sharing device',
    open: 'Open imported shelf',
    unavailable: 'QR scanning is unavailable on this device. Paste the share text below, or enter the address and token manually.',
    failed: 'Could not scan. Allow camera access, check the camera, and try again, or enter the address and token manually.',
    invalid: 'That is not a complete LAN share. On the sharing device, copy the share text or show the QR code again, then retry.',
    unsupportedVersion: 'This share was made by a different version of PlainShelf. Update PlainShelf on both devices, then share again.',
    pairTitle: 'Or pair with a code',
    pairHelp: 'On the computer, press Pair a new device in Share on local network, then type its address and the code it shows.',
    pairAddress: 'Share address',
    pairCode: 'Pairing code',
    pair: 'Pair',
    pairWrongCode: 'That code is wrong. Check the code on the computer and try again; too many wrong codes void it.',
    pairNotWaiting: 'No code is waiting at that address. It may have expired, been used, or been voided. Press Pair a new device on the computer for a new one.',
    pairUnreachable: 'Could not reach the share at that address. Check that both devices are on the same network.',
    pairAddressInvalid: "Enter the share's IP address, such as 192.168.1.20:20001.",
    pairCodeInvalid: 'The pairing code is 6 digits.',
    pairFailed: 'That address answered, but not with a share this app can use. Check that it is the address the sharing device shows, then press Pair a new device there and try again.',
    previewHelp: 'Confirm to add the new shelves as read-only sources. Shelves already on this device keep their name and downloads and get the new token. Each shelf is checked first; one that fails is left as it was.',
    willAdd: 'New',
    willReplaceToken: 'Replaces the token',
    tokenReplaced: 'Token updated'
  },
  mobileReconnect: {
    title: 'Reconnect “{name}”',
    help: 'If the sharing computer was reinstalled, got a new IP address or had its token replaced, get the new connection here. The name and downloaded books are kept.',
    previewHelp: 'These shelves on this device get the new token. Each one is checked first; one that fails keeps its old token.',
    confirm: 'Update token',
    open: 'Open shelf',
    manual: 'Enter the token by hand',
    savedAddress: 'Saved address',
    newAddress: 'New address',
    comparing: 'Comparing the books at the new address with the last saved list…',
    sameShare: 'The token and shelf ID match the saved ones, so this is the same share at a new address.',
    overlap: 'The token is different, but {shared} of the {saved} books last seen on this shelf are also at the new address. Update only if you know this is your computer; a copy of the shelf on another computer looks the same.',
    different: 'Only {shared} of the {saved} books last seen on this shelf are at the new address, so it looks like another shelf with the same ID. Nothing was changed. Add it as a new shelf instead.',
    differentNoneShared: 'None of the {saved} books last seen on this shelf are at the new address, so it looks like another shelf with the same ID. Nothing was changed. Add it as a new shelf instead.',
    noSavedBooks: 'The token is different, and this device has no saved book list for this shelf to compare with. Update only if you know this is the same shelf.',
    emptyShelf: 'The token is different, and the shelf at the new address has no books to compare. Update only if you know this is the same shelf.',
    moveHelp: 'Updating keeps the shelf name and downloaded books, along with your reading positions, history and statistics.',
    confirmMove: 'Update address',
    addressUpdated: 'Address updated',
    compareFailed: 'Could not compare the books at the new address. Nothing was changed.',
    moveFailed: 'Could not update the address. The shelf keeps its old address, token and downloaded books.',
    occupied: 'This device already has downloaded books for the new address, so nothing was changed. Open the shelf at that address, or remove its downloads and try again.',
    notShared: 'This share does not include the shelf. Check that you chose the right computer and that the shelf is ticked in Share on local network.'
  },
  desktopReconnect: {
    help: 'If the sharing computer replaced its token or got a new address, enter the new connection here. The shelf keeps its name, reading positions and history.',
    shareText: 'Share text copied on the sharing computer',
    useManual: 'Enter the address and token by hand',
    useShareText: 'Paste the share text instead',
    close: 'Close reconnecting',
    listed: 'Another shelf on the list already uses that address. Nothing was changed.',
    failed: 'Could not update the connection. The shelf keeps its old address and token.',
    done: 'Reconnected “{name}”.'
  },
  mobileLanFinder: {
    title: 'Shares on this network',
    searching: 'Looking for PlainShelf shares on this network…',
    none: 'No share found. Some networks block devices from finding each other. Type the address below, or go back and scan or paste a LAN share.',
    failed: 'This device could not search the network. Type the address below, or go back and scan or paste a LAN share.',
    pick: 'Use {address}',
    addShelfId: 'Add the shelf ID shown on the sharing device to the end of the URL, then enter its token.'
  },
  app: {
    name: 'PlainShelf',
    mockModeBadge: 'MOCK API MODE',
    startupError: {
      title: 'PlainShelf could not start',
      description: 'Something went wrong while starting the app. Reloading may clear it; if it keeps happening, report the message below.',
      reload: 'Reload'
    },
    renderError: {
      title: 'This page stopped responding',
      description: 'Something went wrong while drawing this page. Reloading usually clears it.',
      reload: 'Reload'
    }
  },
  errorIncident: {
    label: 'Error reference',
    copy: 'Copy',
    copied: 'Copied',
    dismiss: 'Dismiss error reference'
  },
  toast: {
    label: 'Notifications',
    dismiss: 'Dismiss notification'
  },
  security: {
    lanNotice: {
      title: 'Anyone on this network can use this shelf.',
      body: 'PlainShelf has no accounts or passwords: people on the same network can see and change your books. Only open it on a network you trust.',
      docsLink: 'What this means',
      dismiss: 'Got it'
    },
    insecureWarning: {
      title: 'API authentication is off',
      body: 'Anyone who can reach this address can read, change, and delete your entire library.',
      docsLink: 'How to secure this',
      collapse: 'Minimize',
      expand: 'Show security warning',
      badge: 'No API auth'
    }
  },
  language: {
    label: 'Language',
    en: 'English',
    zhHant: '繁體中文',
    book: {
      unspecified: 'Unspecified',
      zhHant: 'Chinese (Traditional)',
      zhHans: 'Chinese (Simplified)',
      ja: 'Japanese',
      ko: 'Korean',
      en: 'English',
      custom: 'Custom...',
      customPlaceholder: 'e.g. zh-TW, zh-HK, fr, de',
      help: 'Use a language code such as en, ja, ko, zh-Hant or zh-Hans; regional codes such as zh-TW also work.',
      invalidTag: 'That is not a valid language tag. Use a form like en, ja, zh-Hant or zh-TW.'
    }
  },
  common: {
    back: 'Back',
    retry: 'Retry',
    cancel: 'Cancel',
    confirm: 'Confirm',
    working: 'Working...',
    closeDialog: 'Close dialog',
    prev: 'Prev',
    next: 'Next',
    page: 'Page {page} / {total}',
    inFolder: ' in {folder}',
    taskStartFailed: 'Failed to start the task',
    taskPollFailed: 'Failed to read task progress',
    decrease: 'Decrease {label}',
    increase: 'Increase {label}'
  },
  layout: {
    expandSidebar: 'Expand sidebar',
    collapseSidebar: 'Collapse sidebar',
    railNavLabel: 'Sidebar navigation',
    foldersNavLabel: 'Folders',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    desktopHistoryNavigation: 'Desktop history navigation',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    sections: {
      library: 'Library',
      folders: 'Folders',
      manage: 'Manage'
    },
    sectionToggleLabels: {
      library: 'Toggle sidebar library',
      folders: 'Toggle sidebar folders',
      manage: 'Toggle sidebar management'
    },
    folderOrder: {
      up: 'Move up',
      down: 'Move down',
      failed:
        'Could not save the complete order. The saved order was reloaded; try the move again.',
      reloadFailed:
        'Could not reload the saved order. Reload folders before trying again.'
    },
    createFolder: {
      add: 'Add folder',
      title: 'New folder',
      nameLabel: 'Folder name',
      namePlaceholder: 'Folder name',
      closeLabel: 'Close new folder dialog',
      invalidName: 'Folder name cannot be empty or contain /.',
      creating: 'Creating...',
      create: 'Create',
      loadingFolders: 'Loading folders...',
      iconLabel: 'Icon',
      iconFailed: 'The folder was created, but its icon could not be saved: {message}'
    },
    folderIcon: {
      shortAction: 'Change icon',
      title: 'Icon for "{name}"',
      label: 'Folder icon',
      default: 'Default',
      save: 'Save',
      saving: 'Saving...',
      closeLabel: 'Close folder icon dialog',
      conflict: "This folder's settings changed elsewhere and have been reloaded. Choose the icon again.",
      failed: 'Failed to save the folder icon'
    },
    deleteFolder: {
      title: 'Delete folder',
      shortAction: 'Delete',
      description: 'This will fail if the folder contains books or child folders.',
      failed: 'Failed to delete folder',
      notEmpty:
        'Cannot delete this folder because it is not empty.\nMove books out and delete child folders first.',
      notEmptyEntries:
        'Cannot delete this folder because it still holds:\n{entries}\nItems PlainShelf does not show, such as .gitkeep, must be removed from the shelf folder on disk.',
      moreEntries: '…and {count} more'
    },
    renameFolder: {
      shortAction: 'Rename',
      title: 'Rename folder',
      nameLabel: 'Folder name',
      placeholder: 'Folder name',
      help: 'Current name: {folderName}',
      confirm: 'Rename',
      renaming: 'Renaming...',
      closeLabel: 'Close rename folder dialog',
      invalid: 'Folder name cannot be empty or contain /.',
      failed: 'Failed to rename folder'
    },
    moveFolder: {
      failed: 'Failed to move folder. Drag a folder onto an existing target folder.',
      moved: 'Moved “{name}” into “{target}”.',
      movedToTop: 'Moved “{name}” to the top level.',
      undo: 'Undo',
      undoFailed: 'Could not move the folder back.',
      undoShelfChanged: 'The folder was not moved back because another shelf is open now.'
    },
    folderReveal: {
      title: 'Make hidden content visible?',
      bookCount: {
        one: 'This folder is marked as adult content and the change takes it out of that mark, so {count} hidden book becomes visible.',
        other: 'This folder is marked as adult content and the change takes it out of that mark, so {count} hidden books become visible.'
      },
      folderOnly:
        'This folder is marked as adult content and the change takes it out of that mark, so the folder becomes visible.',
      note: 'The mark lives in shelf.json, which PlainShelf only reads. To keep it, edit that file instead.',
      confirm: 'Change anyway',
      transferHeld: 'The transfer is waiting for you to confirm that it may make hidden content visible.'
    },
    openFolder: {
      shortAction: 'Open folder',
      failed: 'Failed to open folder.'
    },
    transferFolder: {
      shortAction: 'Transfer to another shelf…',
      title: 'Transfer folder to another shelf',
      description: 'Copy or move the “{folder}” folder — and everything inside it — to a different shelf.',
      shelfLabel: 'Destination shelf',
      chooseShelf: 'Choose a shelf',
      noShelves: 'No other shelf is available to transfer to.',
      parentLabel: 'Destination location',
      parentHint: 'The folder keeps its name and is placed here: {destination}',
      rootFolder: 'All books (top level)',
      loadingFolders: 'Loading folders…',
      foldersFailed: 'Failed to load the destination folders.',
      modeLabel: 'Action',
      modeCopy: 'Copy',
      modeCopyHint: 'Creates new books on the destination shelf. Reading progress is not carried over.',
      readOnlySource: 'This shelf is read-only, so the folder can only be copied out of it.',
      modeMove: 'Move',
      modeMoveHint: 'Keeps the same books and their reading progress, and removes the folder from this shelf.',
      confirm: 'Transfer',
      close: 'Close',
      progressLabel: 'Transfer progress',
      progressCount: '{done} of {total} book(s)',
      failedCount: '{failed} failed',
      pending: 'Preparing…',
      running: 'Transferring…',
      completedCopy: 'Folder copied to the destination shelf.',
      completedMove: 'Folder moved to the destination shelf.',
      partial: 'The transfer finished with problems.',
      failed: 'The transfer failed.',
      errors: {
        conflictFolder:
          'The destination shelf already has a folder with this name. Pick another location, or rename the folder there first.',
        conflictBookId:
          'The destination shelf already holds these books, so a move would overwrite them: {ids}. Copy instead, or remove them there first.',
        failed: 'The transfer could not be started.'
      }
    },
    folderErrors: {
      emptyPath: 'Folder path cannot be empty',
      createFailed: 'Failed to create folder',
      loadFailed: 'Failed to load folders',
      shelfNotReady: 'The shelf is still starting up and did not become ready.'
    },
    moveBookErrors: {
      notFound: 'Book not found.',
      failed: 'Failed to move book.'
    },
    shelf: {
      label: 'Shelf',
      editable: 'Editable',
      readOnly: 'Read-only',
      remote: 'Remote',
      loading: 'Loading shelves...',
      empty: 'No shelves configured',
      unavailableTitle: 'No shelf selected',
      unavailableDescription: 'Configure at least one shelf to browse and read books.',
      unusableDescription: 'The shelf in use is missing its settings or its token. Fix it to keep reading.',
      manage: 'Manage shelves',
      fix: 'Fix this shelf',
      credentialRefused: 'The device this shelf lives on refused the saved token. Reconnect to update it.',
      reconnect: 'Reconnect'
    },
    dashboard: 'Home',
    library: 'Library',
    recentlyRead: 'Recently Read',
    series: 'Series',
    trash: 'Trash',
    downloads: 'Downloads',
    adminLogs: 'Logs',
    settings: 'Settings',
    tabNavLabel: 'Primary',
    readOnly: {
      banner: 'Read-only mode is enabled. Browsing and reading are available, but write operations are disabled.',
      shelfBanner:
        'This shelf is read-only. Browsing, reading and rescanning are available, but write operations are disabled.',
      writeDisabled: 'Server is in read-only mode. Write operations are disabled.',
      shelfWriteDisabled: 'This shelf is read-only. Write operations are disabled.'
    }
  },
  dashboard: {
    title: 'Home',
    loading: 'Loading dashboard...',
    loadFailed: 'Failed to load dashboard data',
    shelfInitializing: 'Shelf is loading, please wait...',
    shelfNotReady: 'The shelf is still starting up and did not become ready.',
    empty: {
      title: 'Your shelf is empty',
      description:
        'Import your first book to get started. PlainShelf keeps it in your shelf folder.',
      readOnlyDescription:
        'This shelf has no books yet.',
      import: 'Import books',
      docs: 'Read the getting started guide',
      pathLabel: 'Shelf folder:',
      openFolderLabel: 'Open shelf folder'
    },
    stats: {
      totalBooks: 'Total Books',
      inProgress: 'In Progress',
      avgStar: 'Average Rating',
      totalChars: 'Total Characters',
      ratingDistribution: 'Rating Distribution',
      starBar: {
        one: '{star} star: {count} book',
        other: '{star} star: {count} books'
      },
      currentStreak: 'Current Streak',
      currentStreakValue: '{days} day(s)'
    },
    tags: {
      title: 'Tags',
      empty: 'No tags yet'
    },
    randomBook: {
      title: 'Random Pick',
      empty: 'No books yet',
      shuffle: 'Shuffle',
      viewDetail: 'View Details',
      readNow: 'Read Now'
    },
    recentReading: {
      title: 'Recently Reading',
      viewAll: 'View all',
      browse: 'Browse library'
    },
    recentlyAdded: {
      title: 'Recently Added',
      viewAll: 'View all'
    },
    heatmap: {
      title: 'Reading Heatmap',
      empty: 'Start reading to see activity build up here.',
      legendLess: 'Less',
      legendMore: 'More',
      cellLabel: '{date}: {minutes} min read'
    }
  },
  settings: {
    title: 'Settings',
    description: 'Manage application options.',
    loadFailed: 'Failed to load settings',
    saveFailed: 'Failed to save setting',
    serverModeLoadFailed: 'Failed to load server mode',
    cover: {
      title: 'Cover'
    },
    pageTurn: {
      title: 'Page turns',
      pagedLabel: 'Turn pages instead of scrolling',
      pagedDescription:
        'Text books move one screen at a time, for e-ink and other screens where scrolling smears. Tap or click the left or right side, swipe, or press Page Up, Page Down, Space or the arrow keys. This preference is stored only on this device.',
      label: 'Animate page turns',
      description:
        'Slides the next chapter in when you swipe in the phone reader, the next screen in when you turn pages in a text book, and the next page in when you turn a comic page. It is always off when the system asks to reduce motion. This preference is stored only on this device.'
    },
    importNotifications: {
      title: 'Notifications',
      label: 'Notify when an import finishes',
      description:
        'When PlainShelf is in the background, a system notification reports how many books or LAN shelves were added after a multi-book or LAN import. This preference is stored only on this device.'
    },
    coverToJpg: {
      label: 'Convert uploaded covers to JPG',
      description: 'Enable this to convert cover images to JPEG when uploading.'
    },
    nsfw: {
      title: 'Adult content'
    },
    showNsfw: {
      label: 'Show adult content',
      description:
        'When this is off, the books your shelf marks as adult content are not served at all: they are absent from the library, the folder tree, search and the dashboard, and opening one by its address gives "not found".',
      markingNote: 'The marks themselves belong to the shelf, not to this setting. Mark a book in its metadata editor.'
    },
    deviceNsfw: {
      title: 'Adult content',
      label: 'Show adult content on this device',
      description:
        'When this is off, the books the shelf marks as adult content are treated as absent on this device: they are missing from the library, the folder tree and the downloads list, and opening one by its address gives "not found".',
      scopeNote:
        'This preference is stored only on this device, and it is not shared with a PlainShelf server. It applies where this app reads a shelf directly from cloud storage; where a server serves the shelf, that server\'s own setting decides.'
    },
    demoStorage: {
      title: 'Browser storage',
      description:
        'This demo keeps the shelf in this browser. By default the browser may clear it when space runs low; you can ask it not to, and the browser decides whether to agree. Clearing site data still deletes the shelf, so export it to keep a copy.',
      statusLabel: 'Status',
      statusPersisted: 'Kept: the browser has agreed not to clear it on its own.',
      statusBestEffort: 'Not kept: the browser may clear it when space runs low.',
      statusUnsupported: 'This browser cannot be asked to keep it.',
      statusMemory: 'Not saved: this browser has no storage for the demo, so a reload starts over.',
      request: 'Ask to keep it',
      declined:
        'The browser declined. Some browsers agree only for a bookmarked, installed or often visited site.'
    },
    readHistory: {
      title: 'Reading history'
    },
    lanShare: {
      title: 'Share on local network',
      label: 'Share selected shelves read-only',
      description:
        'Opens a read-only export another device on this network can open as a shelf, with the address and token below. Nothing can be changed through it. Off, this app opens no network port.',
      addressLabel: 'Network address',
      noAddress: 'No local network address was found. Connect to a network and try again.',
      shelvesLabel: 'Shelves to share',
      noneShared: 'No shelf is ticked, so nothing is shared yet.',
      urlLabel: 'Address',
      tokenLabel: 'Token',
      revealToken: 'Show token',
      qrAlt: 'QR code with the address and token',
      rotate: 'Replace token',
      copy: 'Copy share text',
      copied: 'Copied. Send it to the other device and paste it under Add a shelf.',
      pair: 'Pair a new device',
      pairActive: 'On the other device, enter this code. It works once and expires in {time}.',
      pairCodeLabel: 'Pairing code',
      pairPaired: 'A device at {device} paired. If you did not expect this, press Replace token.',
      pairVoided: 'The code was voided after too many wrong attempts. Press Pair a new device for a new one.',
      pairExpired: 'The code expired. Press Pair a new device for a new one.',
      keepAwakeLabel: 'Keep this Mac awake while sharing',
      keepAwakeDescription:
        'Stops the Mac from sleeping when idle, so other devices can keep reading. The display can still turn off. Closing the lid still puts a laptop to sleep unless it is on power with an external display.',
      firewall:
        'The first time sharing is turned on, your operating system may ask whether PlainShelf may accept incoming connections. Allow it on private networks only.'
    },
    readerLaunch: {
      title: 'Reading',
      label: 'How to open the reader',
      description:
        'What pressing Read does. "Open a new reader" launches a new tab on the web, or the standalone reader app on desktop. "Open in this window" navigates in place instead. This preference is stored only on this device.',
      newReader: 'Open a new reader',
      inWindow: 'Open in this window'
    },
    pdfOpen: {
      title: 'PDF files',
      label: 'How to open PDFs',
      description:
        'What pressing Read does for a PDF. The default program opens the PDF in your shelf, so changes saved there change it; a read-only shelf opens a copy. Reading progress there is not recorded in PlainShelf. This preference is stored only on this device.',
      copyDescription:
        'What pressing Read does for a PDF. Another app opens a read-only copy of it. Reading progress and edits made there are not saved back. This preference is stored only on this device.',
      builtIn: 'Built-in reader',
      defaultApp: 'Default program'
    },
    epubOpen: {
      title: 'EPUB files',
      label: 'How to open original EPUBs',
      description:
        'What the original EPUB button on a book page does. The built-in viewer never changes the file. The default program opens the EPUB in your shelf, so changes saved there change it; a read-only shelf opens a copy. Read always opens the converted text. This preference is stored only on this device.',
      builtIn: 'Built-in viewer',
      defaultApp: 'Default program'
    },
    language: {
      title: 'Language',
      label: 'Display language',
      description:
        'The language of the interface. This preference is stored only on this device.'
    },
    theme: {
      title: 'Appearance',
      label: 'Theme',
      description: 'Light or dark interface colors. System follows your device setting. Stored only on this device.',
      system: 'System',
      light: 'Light',
      dark: 'Dark'
    },
    palette: {
      label: 'Color palette',
      description: 'The color family of the interface. It works with any theme and leaves reader pages and shelf backgrounds alone. Stored only on this device.',
      beige: 'Beige',
      lavender: 'Lavender'
    },
    tabs: {
      general: 'General',
      reading: 'Reading',
      importCovers: 'Import & covers',
      shelves: 'Shelves',
      system: 'System'
    },
    epubImport: {
      title: 'Import defaults',
      description:
        'Every import keeps the original file, and formats PlainShelf can read get a copy suited to reading. EPUB and FB2 have a choice; the import dialog can override it for one batch, and the sources editor can convert a kept original again.',
      formats: {
        text: 'TXT and Markdown',
        textOutcome: 'Saved as UTF-8 text and read directly.',
        pdfOutcome: 'Original kept and read directly.',
        cbzOutcome: 'Original kept; read as the comic pages unpacked from it.',
        file: 'Kindle, KEPUB, CBR, CB7, CBT, DJVU and DOCX',
        fileOutcome: 'Original kept for download; cannot be read in PlainShelf.'
      },
      presetLabel: 'EPUB and FB2: convert to',
      presetHelp:
        'Markdown stores chapters as H2 headings and keeps supported illustrations. Plain text has no chapter navigation or Markdown images. Comic pages suit an EPUB made of page images; an EPUB without them, or any FB2, is converted to Markdown instead.',
      presetMarkdown: 'Markdown (chapter headings)',
      presetPlain: 'Plain text',
      presetImages: 'Comic pages (images)',
      includeDescriptionLabel: 'Description in the text',
      includeDescriptionHelp:
        'Put the book description at the start of the text as well. It is always saved to the book metadata either way.',
      save: 'Save',
      saving: 'Saving...'
    },
    logs: {
      title: 'Logs'
    },
    logRetention: {
      label: 'Log retention',
      description:
        'How many days of log files the server keeps. Older files are deleted when the log rotates, which happens the first time the server writes a log line on a new day. Use 0 to keep every file.',
      keepsEverything: 'No log file is deleted.',
      deletesOlderThan: 'Log files older than {days} days are deleted.',
      invalid: 'Log retention must be a whole number of days between 0 and 3650.'
    },
    readHistoryLimit: {
      label: 'Reading history limit',
      description:
        'Maximum number of recently read books to keep on this device. Reading history is stored locally and never sent to the server. Use 0 to disable retaining history.',
      invalid: 'Reading history limit must be a non-negative whole number.'
    },
    about: {
      title: 'About',
      description: 'PlainShelf is a local-first personal reading library for lightweight reading content, with a filesystem-first data model and a web-based reading interface.',
      version: 'Version',
      repository: 'Repository',
      thirdPartyFonts: 'Third-party font licenses',
      thirdPartySoftware: 'Third-party software licenses',
      fontAttribution: 'Google Inc. · SIL Open Font License 1.1 · package version 5.3.0',
      source: 'Source',
      license: 'Full license text',
      licenseTitle: '{font} license',
      licenseLoading: 'Loading license text…',
      licenseLoadFailed: 'The bundled license text could not be loaded.',
      licenseClose: 'Close'
    },
    downloads: {
      title: 'Downloaded books',
      description: 'Manage books saved to this device for offline reading.',
      open: 'Manage downloads'
    },
    ignoredDirs: {
      title: 'Skipped directories',
      description:
        'Directories with these names on {shelf} are not folders: the scan skips them and the books inside them are not listed. A name matches wherever it appears and without regard to case. Directories whose names start with a dot are always skipped.',
      replaces:
        'This list replaces the built-in defaults rather than adding to them. Keep every default you still want skipped.',
      sourceDefault: 'This shelf uses the built-in defaults.',
      sourceShelfConfig: "This shelf uses its own list, saved in the shelf's shelf.json.",
      missingDefaults:
        'This list leaves out {names}, which PlainShelf skips by default. Directories with those names will be listed as folders, and any books inside them will appear in the library.',
      empty: 'Nothing is skipped except hidden directories.',
      name: 'Directory name',
      reason: 'Reason',
      reasonPlaceholder: 'Optional',
      add: 'Add directory',
      remove: 'Remove',
      discard: 'Discard changes',
      reset: 'Use the defaults',
      resetHelp:
        "Using the defaults removes this shelf's own list, so the shelf follows the built-in defaults, including any a later version adds.",
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved. The library now uses this list.',
      nameRequired: 'Every row needs a directory name.',
      readOnly: 'This shelf is read-only, so its list cannot be changed here.',
      loading: 'Loading…',
      loadFailed: 'Failed to load the skipped directories.',
      saveFailed: 'Failed to save the skipped directories.',
      conflict: "The shelf's shelf.json changed since this list was loaded. Reload to see the current list.",
      reload: 'Reload'
    },
    skippedDirs: {
      title: 'Directories the last scan skipped',
      description:
        'A book missing from the library may sit inside a skipped directory. Checking lists what the last scan skipped and counts the books inside each one. On a network share this reads every skipped directory, so it can take a while.',
      check: 'Check skipped directories',
      checking: 'Checking…',
      unavailable:
        'This shelf was listed from its exported book cache rather than scanned, so there is nothing to report. Update the book list to scan it.',
      none: 'The last scan skipped no directory.',
      holdBooks: {
        one: '{count} skipped directory holds books. They do not appear in the library.',
        other: '{count} skipped directories hold books. They do not appear in the library.'
      },
      books: {
        one: '{count} book',
        other: '{count} books'
      },
      noBooks: 'No skipped directory holds a book.',
      noBooksHere: 'no books',
      unreadable: 'could not be read',
      showRest: {
        one: 'Show {count} skipped directory without books',
        other: 'Show {count} skipped directories without books'
      },
      ruleHidden: 'name starts with a dot',
      ruleDefault: 'built-in default',
      ruleShelfConfig: "this shelf's list",
      failed: 'Failed to check the skipped directories.'
    },
    bookCache: {
      title: 'Mobile book cache',
      description:
        'Each shelf keeps a listing of its books in its app folder so a phone reading the same shelf from cloud storage does not have to scan it. It is refreshed automatically; update it now if a phone should see recent changes right away.',
      export: 'Update now',
      exporting: 'Updating…',
      success: 'Book cache updated.',
      failed: 'Failed to update the book cache.'
    },
    serverAccess: {
      title: 'Network access',
      loadFailed: 'Could not read the server access settings.',
      confPath: 'Config file',
      confPathUnknown: 'not reported',
      listenAddr: 'Listening on',
      reach: 'Who can connect',
      reachLoopback: 'Only this computer',
      reachLAN: 'Other devices on the network',
      securityMode: 'Security mode',
      protectRead: 'Reading needs the token (protect_read)',
      on: 'On',
      off: 'Off',
      allowedOrigins: 'Allowed origins (allowed_origins)',
      openTitle: 'To open the shelf to other devices on your network',
      openSteps:
        'Edit these three settings in the config file: listen on all interfaces with server_conf.addr, keep app_conf.security.mode set, and add the address the other device will open to app_conf.security.allowed_origins.',
      openNoLAN:
        'This server found no local network address. Replace <LAN-IP> with this computer\'s address on your network.',
      openRestart: 'Restart the server after saving the file; the listening address is only read at startup.'
    },
    shelves: {
      title: 'Shelves',
      loadFailed: 'Failed to load shelves',
      empty: 'No shelves configured.',
      serverManaged:
        "Shelves are managed by the server configuration. To add one, edit the server's config file, then restart the server.",
      serverManagedLink: 'How to add a shelf',
      name: 'Name',
      idColumn: 'ID',
      remove: 'Delete',
      removing: 'Removing...',
      removeFailed: 'Failed to remove shelf',
      removeShelfTitle: 'Delete shelf',
      removeConfirmDescription: 'This only removes the shelf from PlainShelf; the directory will not be deleted.',
      removeRemoteConfirmDescription:
        'This only removes the shelf from PlainShelf; the books on the other device stay. Books downloaded from it to this device are deleted.',
      addShelf: 'Add a shelf',
      addShelfTitle: 'Add a shelf',
      addShelfCloseLabel: 'Close create shelf dialog',
      addShelfNameLabel: 'Shelf name',
      addShelfNamePlaceholder: 'Novels',
      addShelfDirectoryLabel: 'Folder path',
      addShelfDirectoryPlaceholder: '/home/you/Books',
      addShelfBrowse: 'Browse...',
      addShelfSubmit: 'Add shelf',
      addShelfAdding: 'Creating...',
      addShelfFailed: 'Failed to create shelf',
      addShelfIDPreview: 'Shelf ID:',
      addShelfLocationLabel: 'Shelf location',
      addShelfLocationNew: 'New folder',
      addShelfLocationNewHelp: 'Created in PlainShelf’s shelves directory',
      addShelfLocationExisting: 'Existing folder',
      addShelfLocationExistingHelp: 'Point at your own folder, opened as is',
      addShelfLocationBrowser: 'In this browser',
      addShelfLocationBrowserHelp: 'Kept in this browser’s storage, which it may clear',
      addShelfLocationFolder: 'Folder on this computer',
      addShelfLocationFolderHelp: 'An empty folder or an existing shelf, up to 512 MiB',
      addShelfFolderLabel: 'Folder',
      addShelfFolderPlaceholder: 'No folder chosen',
      folderNeedsPermission: 'The browser needs your permission to open this folder again.',
      qrConfirm: 'Import shelves',
      qrDone: 'Done',
      qrTitle: 'Paste QR content to add them all',
      qrPaste: 'QR JSON content',
      qrPreview: 'Preview shelves',
      qrHelp: 'Preview first, then confirm to add all listed shelves as read-only PlainShelf sources. Failed sources are not saved. Shelves already on the list keep their name and get the new token.',
      qrAdded: 'Added',
      qrExists: 'Already exists; the token has not changed',
      qrFailed: 'Could not import this shelf',
      addShelfDefaultPath: 'Folder to create:',
      addShelfDirectoryNotAbsolute: 'Enter a full path, starting from the root of the drive.',
      removeConfirmYes: 'Delete shelf',
      addShelfFolderNotFound: 'This folder was not found. Check the path, or connect the drive it is on.',
      addShelfFolderListed: 'This folder is already the shelf “{name}”. Choose another folder.',
      addShelfFolderLocked:
        'This folder is open in another PlainShelf, on this computer or another one. Close it there and try again, or add it as read-only.',
      localOpenFailed: 'Could not open this shelf.',
      localOpenFailedReason: 'Could not open this shelf: {reason}',
      virtualOpenFailed: 'Could not open this virtual shelf. Check the connection and unlock the keychain, then retry.',
      openFolder: 'Open folder',
      openFolderFailed: 'Failed to open shelf folder',
      modify: 'Modify',
      modifyShelfTitle: 'Modify shelf',
      modifyShelfCloseLabel: 'Close modify shelf dialog',
      modifyShelfSubmit: 'Save',
      modifyShelfSaving: 'Saving...',
      modifyShelfFailed: 'Failed to modify shelf',
      shelfBusy: 'This shelf is still in use, for example by a background task. Nothing was changed. Please try again shortly.',
      modifyShelfIDLabel: 'ID',
      modifyShelfPathLabel: 'Path',
      modifyShelfNameLabel: 'Shelf name',
      modifyShelfNamePlaceholder: 'Novels',
      readOnlyLabel: 'Read-only shelf',
      readOnlyHelp:
        'Open the shelf without writing anything to it — a restored backup, a read-only mount, an archived snapshot. Its books can be browsed and read; nothing can be added, edited or deleted.',
      readOnlyEffectLock: 'File locking is turned off, because taking the lock is itself a write.',
      readOnlyEffectBookCache: 'The exported book cache is not written for this shelf.',
      readOnlyEffectPath:
        'The directory is never created: the path has to exist already, or the shelf will not open.',
      scanIntervalLabel: 'Scan interval',
      scanIntervalModeDefault: 'Use the default (every minute)',
      scanIntervalModeEvery: 'Scan at most every…',
      scanIntervalModeAlways: 'Scan on every refresh',
      scanIntervalAmountLabel: 'Scan interval amount',
      scanIntervalUnitLabel: 'Scan interval unit',
      scanIntervalUnitSeconds: 'seconds',
      scanIntervalUnitMinutes: 'minutes',
      scanIntervalUnitHours: 'hours',
      scanIntervalHelpDefault:
        'A full scan of the shelf runs at most once a minute; books added outside PlainShelf appear at the next one.',
      scanIntervalHelpEvery:
        'A longer interval means less disk and network work, and a longer wait before books added outside PlainShelf show up.',
      scanIntervalHelpAlways:
        'Every refresh walks the whole shelf. Fine on a local disk, expensive on a network shelf.',
      scanIntervalAdjusted:
        'The saved interval {value} cannot be shown exactly by these controls and has been replaced by the value above.',
      advancedSettings: 'Advanced settings',
      bookCheckIntervalLabel: 'Per-book check interval',
      bookCheckIntervalAmountLabel: 'Per-book check interval amount',
      bookCheckIntervalHelpDefault:
        'Follows the scan interval. On a network shelf this is where most list-view I/O comes from, so set it higher than the scan interval if list views feel slow.',
      bookCheckIntervalHelpEvery:
        'Between checks, list views are served from memory with no filesystem access. A longer interval means fewer network round-trips and a longer wait before edits to a book made outside PlainShelf show up.',
      bookCheckIntervalHelpAlways:
        'Every list view re-checks each book on disk. Fine on a local disk, expensive on a network shelf.'
    }
  },
  adminLogs: {
    title: 'Logs',
    refresh: 'Refresh',
    description: 'Select a log source and date to inspect the log file content.',
    name: 'Name',
    date: 'Date',
    source: 'Source',
    filename: 'Filename',
    size: 'Size',
    empty: 'No log files are available to browse.',
    emptyHint:
      'Only loggers with log_file.type set to filename_rotate or filename appear here; loggers writing to stderr or stdout (the default) do not. To browse logs, configure a file type — or, if one is already configured, wait for its first file to be written and reload.',
    emptyContent: 'The selected log file is empty.',
    missingForDate: 'No log file is available for {date}.',
    loadingList: 'Loading log files...',
    loadingContent: 'Loading log content...',
    loadFailed: 'Failed to load log files',
    loadContentFailed: 'Failed to load log content',
    truncated: 'Showing the last {shown} of this {total} file.',
    loadMore: 'Load more'
  },
  maintenance: {
    duplicateContent: 'Duplicate Content',
    duplicates: {
      description: 'Maintenance view for books with identical content, and comics that share almost every page.',
      scanning: 'Scanning duplicate content groups...',
      empty: 'No duplicate content found.',
      emptyHint: 'Your library looks clean.',
      loadFailed: 'Failed to load duplicate content',
      groupTitle: 'Duplicate Group #{index}',
      groupSummary: '{count} books share identical content',
      overlapTitle: 'Possible Duplicate #{index}',
      overlapSummary: '{shared} pages in common; {a} has {extraA} more, {b} has {extraB} more',
      comicHash: {
        missingNote: '{missing} of {total} comics have no page hashes yet and are left out',
        allHashed: 'All {total} comics have page hashes',
        build: 'Hash comic pages',
        building: 'Hashing… {percent}%',
        failed: 'Could not hash comic pages.',
        readOnly: 'A read-only shelf cannot hash comic pages.'
      },
      open: 'Open',
      delete: 'Delete',
      deleting: 'Deleting...',
      deleteLabel: 'Delete {title}',
      untitledBook: 'book',
      deleteFailed: 'Failed to delete book'
    },
    similarContent: 'Similar Content',
    similar: {
      description: 'Books that are similar but not byte-for-byte identical: other editions, trimmed copies, or two transcripts of one recording.',
      scanning: 'Comparing books…',
      empty: 'No similar books at this level.',
      emptyHint: 'Loosen the level, or turn off the trimmed-copies filter, to widen the search.',
      loadFailed: 'Failed to compare books',
      estimate: {
        title: 'This comparison is larger than the automatic budget.',
        counts: '{fingerprinted} of {total} books have fingerprints, producing {pairs} comparisons.',
        work: 'About {work} merge steps (roughly {seconds} seconds).',
        confirm: 'Compare anyway'
      },
      resultCount: {
        one: '{count} pair',
        other: '{count} pairs'
      },
      tiersLabel: 'Similarity',
      tiers: {
        nearIdentical: 'Nearly identical',
        sameBook: 'Same book, other edition',
        sameSource: 'Possibly same source'
      },
      advanced: 'Advanced',
      thresholdLabel: 'Minimum similarity',
      diffReadout: '≈ {count} in 100 characters differ',
      subsetToggle: 'Only trimmed copies (one edited down from the other)',
      relations: {
        identical_after_normalize: 'Identical after normalizing',
        subset: 'Trimmed copy',
        near_identical: 'Nearly identical',
        same_source: 'Same source'
      },
      pairSimilarity: '{percent}% similar',
      fingerprint: {
        missingNote: '{missing} of {total} books have no fingerprint yet',
        allBuilt: 'All {total} books are fingerprinted',
        build: 'Build fingerprints',
        building: 'Building… {percent}%',
        forceRebuild: 'Force rebuild',
        forceRebuilding: 'Rebuilding… {percent}%',
        forceConfirmTitle: 'Rebuild every fingerprint?',
        forceConfirmBody:
          'This ignores the cache and recomputes the fingerprint of every source from scratch, which can take a while on a large shelf. Existing fingerprints are not lost — they are just rebuilt. Only do this if similarity results look wrong.',
        forceConfirmAction: 'Rebuild all',
        busy: 'A fingerprint sweep is already running — try again once it finishes.',
        failed: 'Could not build fingerprints.',
        readOnly: 'A read-only shelf cannot build fingerprints.'
      },
      card: {
        moreComplete: 'More complete',
        charsLabel: 'Characters',
        formatLabel: 'Format',
        sourcesLabel: 'Sources',
        folderLabel: 'Folder',
        addedLabel: 'Added',
        fewerChars: '{count} fewer',
        relationDesc: {
          identical_after_normalize: 'Character-for-character identical; only line breaks and punctuation differ.',
          near_identical: 'About {count} in every 100 characters differ.',
          subset: 'Almost all of the lower copy sits inside the upper one — about {percent}% less content.',
          same_source: 'About {count} in every 100 characters differ; likely two transcripts of one source.'
        },
        deleteKeepNote: 'The other copy “{otherTitle}” stays on the shelf.',
        deleteCompare: 'This copy has {thisChars} characters; the other has {otherChars}.',
        deleteMoreCompleteWarning: 'This is the more complete copy — deleting it drops content the other one is missing.'
      }
    },
  },
  library: {
    allBooks: 'All books',
    spineTiers: {
      collapseAll: 'Collapse all',
      expandAll: 'Expand all',
      seeAll: 'See all',
      openFolder: 'See all books in {folder}',
      more: {
        one: '{count} more book',
        other: '{count} more books'
      }
    },
    searchPlaceholder: 'Search books...',
    clearSearch: 'Clear search',
    sort: 'Sort',
    sortBy: {
      updated: 'Updated',
      created: 'Created',
      title: 'Title'
    },
    order: {
      asc: 'Asc',
      desc: 'Desc'
    },
    charCount: {
      label: 'Characters',
      minLabel: 'Minimum characters',
      maxLabel: 'Maximum characters',
      minPlaceholder: 'Min',
      maxPlaceholder: 'Max',
      clear: 'Clear character range',
      unknownNote: '{count} with an unknown character count',
      refreshStats: {
        action: {
          one: 'Update statistics for {count} book',
          other: 'Update statistics for {count} books'
        },
        busy: 'Updating… {percent}%',
        done: {
          one: 'Updated {count} book',
          other: 'Updated {count} books'
        },
        partial: 'Updated {succeeded} books, {failed} failed',
        failed: 'Could not update content statistics.'
      }
    },
    import: 'Import ▾',
    importFromFiles: 'Import from files',
    newEmptyBook: 'New empty book',
    backdrop: {
      button: 'Shelf background',
      title: 'Shelf background',
      hint: 'Set per shelf and kept on this device only. Nothing is written to the shelf.',
      fill: 'Background',
      none: 'None',
      placement: 'Show in',
      scene: {
        'twilight-study': 'Twilight study'
      },
      placements: {
        sidebar: 'Sidebar',
        content: 'Pages',
        both: 'Both'
      },
      strength: 'Page strength',
      swatch: {
        sage: 'Sage',
        sky: 'Sky',
        lavender: 'Lavender',
        rose: 'Rose',
        sand: 'Sand',
        slate: 'Slate'
      },
      chooseImage: 'Choose image…',
      replaceImage: 'Replace image…',
      reset: 'Reset to default',
      limit: 'Images up to {max} MB.',
      done: 'Done',
      close: 'Close shelf background',
      notImage: 'That file is not an image.',
      tooLarge: 'The image is larger than {max} MB. Choose a smaller one.',
      quotaExceeded: 'This device has no room left to store the image. Choose a smaller one or clear another shelf\'s background.',
      saveFailed: 'Could not save the background on this device.'
    },
    offline: {
      downloadedOnly: 'Cannot reach this shelf. Only downloaded books are listed.',
      sourceUnreachable: 'Cannot reach this shelf. The list is from the last update, and only downloaded books can be opened.',
      retrying: 'Retrying…'
    },
    empty: {
      noDownloadedBooks: 'No downloaded books.',
      noBooksFound: 'No books found for "{query}"{folderSuffix}.',
      noBooksInFolder: 'No books in {folder}.',
      noBooksYet: 'No books yet.',
      noBooksInCharCountRange: 'No books in this character range.',
      noBooksMatchFilters: 'No books match the current filters.',
      clearFiltersHint: 'Try a different search, or clear the search and filters to see every book here.',
      clearFilters: 'Clear filters',
      noBooksForCondition: 'No books match {condition}.'
    },
    filters: {
      button: 'Filter',
      buttonActive: 'Filter, {count} active',
      title: 'Filters',
      close: 'Close filters',
      clearAll: 'Clear all',
      chipsLabel: 'Active filters',
      removeChip: 'Remove {filter}',
      facetSearchPlaceholder: 'Search…',
      facetSearchLabel: 'Search {field}',
      facetEmpty: 'No values',
      value: {
        any: 'Any',
        has: 'Present',
        unset: 'Unset'
      },
      chip: {
        pair: '{field}: {value}',
        separator: ', '
      },
      fields: {
        author: {
          label: 'Author',
          emptyNote: 'A book with no author, or only blank authors, counts as unset.'
        },
        tags: {
          label: 'Tags',
          emptyNote: 'A book with no tags, or only blank tags, counts as untagged.'
        },
        series: {
          label: 'Series',
          emptyNote: 'A book with no series name counts as unset.'
        },
        language: {
          label: 'Language',
          emptyNote: 'A book with no language set counts as unset.'
        },
        cover: {
          label: 'Cover',
          emptyNote: 'A book counts as having a cover only when a cover image file is stored.'
        },
        charCount: {
          label: 'Characters',
          emptyNote: 'A book whose character count has not been computed shows as unknown below.'
        }
      }
    },
    titleSearch: 'Search',
    titleFolder: 'Folder',
    moreActions: 'More library actions',
    refreshShelf: 'Update book list',
    refreshingShelf: 'Updating…',
    lastSynced: 'Updated {time}',
    neverSynced: 'Never updated',
    scanFound: 'Found {books} in {folders}',
    scanBooks: {
      one: '{count} book',
      other: '{count} books'
    },
    scanFolders: {
      one: '{count} folder',
      other: '{count} folders'
    },
    scanInProgress: 'This shelf is already being scanned. Try again once it finishes.',
    scanRateLimited: 'Updating too often. Try again in {seconds} seconds.',
    loadFailed: 'Failed to load books',
    refreshFailed: 'Failed to update the book list',
    requestTimeout: 'Request timed out — the shelf may be slow or unavailable.',
    shelfNotReady: 'The shelf is still starting up and did not become ready.'
  },
  fileDownload: {
    download: 'Download',
    export: 'Export file',
    busy: 'Preparing...',
    current: 'Current version: {name}',
    currentUnlisted: 'Current version',
    original: 'Original file: {name}',
    wholeBook: 'Whole book (all files)'
  },
  externalOpen: {
    openEpub: 'Open original EPUB',
    opening: 'Opening in the default program. Reading progress there is not recorded in PlainShelf.',
    openedCopy: 'Opened a read-only copy. Reading progress and edits made there are not saved back.',
    epubNote:
      'Open original EPUB opens the file in this shelf, so changes saved in the other program change it. Read shows them only after you convert the original again. Reading progress there is not recorded.',
    pdfNote:
      'Read opens the PDF in this shelf in the default program, so changes saved there change it. Reading progress there is not recorded.',
    copyNote:
      'Other programs open a read-only copy of this book. Reading progress and edits made there are not saved back.',
    noApp: 'No program on this device is set to open this file. Install one, or download the file instead.',
    launchFailed: 'The default program could not be started. You can download the file instead.',
    needsConnection:
      'The original file is not on this device. Connect to the shelf, then try again.',
    openFailed: 'Could not open the file: {reason}',
    download: 'Download instead'
  },
  bookDetail: {
    documentTitle: 'Book',
    loading: 'Loading book details...',
    root: 'All books',
    folderPath: 'Book folder path',
    ratingLabel: 'Rated {rating} stars',
    seriesValue: '{name} #{index}',
    emptyDetails: 'No additional details are available for this book.',
    sections: {
      info: 'Book information',
      notes: 'Notes',
      chapters: 'Chapters'
    },
    chapters: {
      showAll: 'Show all {count} chapters',
      showLess: 'Show fewer chapters'
    },
    fields: {
      format: 'Format',
      language: 'Language',
      publishedAt: 'Published',
      series: 'Series',
      tags: 'Tags',
      lines: 'Lines',
      characters: 'Characters',
      pages: 'Pages',
      size: 'Size',
      comment: 'Book note',
      importNotes: 'Import note'
    },
    importNote: {
      remove: 'Remove',
      removeLabel: 'Remove import note',
      removeFailed: 'Could not remove the import note.',
      confirm: {
        title: 'Remove import note?',
        message: 'The note records how this text was imported or converted. Removing it cannot be undone, and the text itself is untouched.',
        confirm: 'Remove note'
      }
    },
    progress: {
      sectionLabel: 'Reading progress and actions',
      eyebrow: 'Reading progress',
      label: '{percent}% read',
      deviceOnly: 'Progress is saved on this device only; other devices and browsers keep their own.',
      start: 'Not started',
      continue: 'Continue where you left off',
      reread: 'Finished'
    },
    fileOnly: {
      sectionLabel: 'File actions',
      title: 'PlainShelf cannot open this format',
      hint: 'The original file is kept here. Save it to read it in another program.'
    },
    actions: {
      startReading: 'Start reading',
      continueReading: 'Continue reading · {percent}%',
      reread: 'Read again',
      more: 'More',
      edit: 'Edit',
      viewEpub: 'View original EPUB',
      editSources: 'Edit content',
      updateStats: 'Update content stats',
      updatingStats: 'Updating stats...',
      openFolder: 'Open folder',
      copyTo: 'Copy to…',
      moveTo: 'Move to…',
      transferTo: 'Transfer to another shelf…',
      moveToTrash: 'Move to trash',
      movingToTrash: 'Moving...',
      dismiss: 'Dismiss'
    },
    messages: {
      imported: 'Book imported successfully.',
      saved: 'Book details saved.',
      copied: 'Book copied.',
      exported: 'Exported to {location}',
      downloadRequired: 'Download this book to your device before you can read it.',
      downloadFinished: 'This book is on your device. You can read it now.',
      readerLaunchFailed:
        'The standalone reader did not open, so the book opened in this window instead. Check that PlainShelf Reader is installed.'
    },
    errors: {
      restartReading: 'Failed to restart the book.',
      updateStats: 'Failed to update content stats',
      loadFailed: 'Failed to load detail',
      deleteFailed: 'Failed to delete book',
      downloadFailed: 'Failed to download book',
      exportNeedsServer: 'Connect to the server to export this file.',
      downloadInterrupted: 'The download stopped before it finished. If the book was being changed, try again.',
      openFolderFailed: 'Failed to open book folder',
      moveFailed: 'Failed to move book',
      copyFailed: 'Failed to copy book',
      transferFailed: 'Failed to start the transfer',
      transferPollFailed: 'Lost track of the transfer progress.'
    },
    move: {
      title: 'Move book'
    },
    copy: {
      title: 'Copy book',
      confirm: 'Copy',
      copying: 'Copying...'
    },
    transfer: {
      title: 'Transfer to another shelf',
      description: 'Copy or move “{title}” to a different shelf.',
      shelfLabel: 'Destination shelf',
      chooseShelf: 'Choose a shelf',
      noShelves: 'No other shelf is available to transfer to.',
      folderLabel: 'Destination folder',
      rootFolder: 'All books (top level)',
      loadingFolders: 'Loading folders…',
      foldersFailed: 'Failed to load the destination folders.',
      modeLabel: 'Action',
      modeCopy: 'Copy',
      modeCopyHint: 'Creates a new book on the destination shelf. Reading progress is not carried over.',
      readOnlySource: 'This shelf is read-only, so the book can only be copied out of it.',
      modeMove: 'Move',
      modeMoveHint: 'Keeps the same book and its reading progress, and removes it from this shelf.',
      confirm: 'Transfer',
      close: 'Close',
      progressLabel: 'Transfer progress',
      pending: 'Preparing…',
      running: 'Transferring…',
      completedCopy: 'Book copied to the destination shelf.',
      completedMove: 'Book moved to the destination shelf.',
      partial: 'The transfer finished with problems.',
      failed: 'The transfer failed.'
    },
    cover: {
      options: 'Cover options',
      upload: 'Upload',
      remove: 'Remove',
      generate: 'Generate cover',
      uploading: 'Uploading cover...',
      removing: 'Removing cover...',
      updated: 'Cover updated.',
      removed: 'Cover removed.',
      dropHint: 'Drop the image to update the cover',
      unsupported: 'Only JPG, JPEG, PNG, WebP, and GIF are supported.',
      uploadFailed: 'Cover upload failed',
      uploadFailedWithReason: 'Cover upload failed: {reason}',
      removeFailed: 'Cover removal failed',
      removeFailedWithReason: 'Cover removal failed: {reason}',
      confirmTitle: 'Update book cover?',
      confirmQuestion: 'Use this image as the new book cover?',
      confirm: 'Update cover',
      fromPage: {
        open: 'Choose from pages',
        first: 'Use first page',
        title: 'Choose a page as cover',
        missing: 'Missing'
      },
      generator: {
        title: 'Generate cover',
        close: 'Close cover generator',
        bookTitle: 'Title',
        author: 'Author',
        noAuthor: '(no author)',
        background: 'Background style',
        layout: 'Layout',
        cancel: 'Cancel',
        save: 'Save',
        saving: 'Saving...',
        noTitle: '(no title)',
        canvasUnavailable: 'Cover generation failed: canvas is not available.',
        exportFailed: 'Failed to export the cover image.',
        saveFailed: 'Failed to save the cover.',
        backgrounds: {
          plainLight: 'Plain light',
          plainDark: 'Plain dark',
          warmPaper: 'Warm paper',
          softGradient: 'Soft gradient',
          minimalSolid: 'Minimal solid color'
        },
        layouts: {
          centered: 'Centered title, author below',
          topBottom: 'Title near top, author near bottom',
          largeTitle: 'Large title centered',
          minimal: 'Minimal layout'
        }
      }
    }
  },
  bookCollection: {
    noFolder: 'No folder',
    noDate: 'No date',
    volume: '#{index}',
    loadingBooks: 'Loading books...',
    shelfInitializing: 'Shelf is loading, please wait...',
    shelfUnreachable: 'The shelf is taking too long to respond. It may be unavailable (e.g. SMB mount disconnected).',
    booksCount: {
      one: '{count} book',
      other: '{count} books'
    },
    viewMode: {
      list: 'List',
      card: 'Card',
      title: 'Title',
      spine: 'Spine'
    },
    nsfwBadge: {
      label: 'NSFW',
      title: 'Marked as adult content'
    },
    downloadState: {
      notDownloaded: 'Not downloaded',
      downloaded: 'Downloaded',
      updateAvailable: 'Update available',
      downloading: 'Downloading...',
      failed: 'Download failed'
    },
    contextMenu: {
      read: 'Read',
      openDetail: 'Open Detail',
      openBookFolder: 'Open Book Folder',
      download: 'Download',
      edit: 'Edit',
      delete: 'Delete'
    },
    selection: {
      toolbarLabel: 'Selected books actions',
      mobileToolbarLabel: 'Selected books download bar',
      selectedCount: '{count} selected',
      selectBook: 'Select {title}',
      selectAll: 'Select page',
      move: 'Move',
      trash: 'Move to trash',
      download: 'Download to device',
      downloading: 'Downloading...',
      moveTitle: 'Move selected books',
      moveTarget: 'Destination',
      rootFolder: 'All books (top level)',
      chooseFolder: 'Choose a destination',
      newFolder: 'New folder…',
      newFolderName: 'New folder in {parent}',
      newFolderCancel: 'Cancel new folder',
      confirmMove: 'Move {count} books',
      confirmMoveOne: 'Move 1 book',
      moving: 'Moving...',
      seriesAction: 'Set series',
      seriesTitle: 'Set series for selected books',
      seriesName: 'Series name',
      seriesNamePlaceholder: 'e.g. The Expanse',
      seriesStartIndex: 'Starting number',
      seriesHelp: 'Books are numbered in title order, adding 1 for each book.',
      seriesClear: 'Remove series from these books',
      seriesNameRequired: 'Enter a series name.',
      seriesStartInvalid: 'Starting number must be 0 or more.',
      confirmSeries: 'Apply to {count} books',
      confirmSeriesOne: 'Apply to 1 book',
      trashTitle: 'Move selected books to trash',
      trashQuestion: {
        one: 'Move {count} selected book to the trash?',
        other: 'Move {count} selected books to the trash?'
      },
      trashDescription: 'You can restore these books later from Trash.',
      confirmTrash: 'Move to trash',
      processing: 'Processing books...',
      progressLabel: 'Batch operation progress',
      complete: {
        one: '{count} book completed.',
        other: '{count} books completed.'
      },
      partial: '{succeeded} completed; {failed} failed.',
      failed: 'The batch operation failed.',
      close: 'Close',
      startFailed: 'Failed to start the batch operation',
      pollFailed: 'Lost track of the batch operation progress.',
      downloadComplete: {
        one: '{count} book downloaded.',
        other: '{count} books downloaded.'
      },
      downloadPartial: '{succeeded} downloaded; {failed} failed.',
      failureCodes: {
        not_found: 'Book not found',
        unsupported_schema: 'Book was created by a newer PlainShelf version',
        move_failed: 'Could not move the book',
        trash_failed: 'Could not move the book to trash',
        set_series_failed: 'Could not update the book series',
        download_failed: 'Could not download the book'
      }
    }
  },
  pagination: {
    perPage: 'Per page',
    booksSuffix: ' books',
    firstPage: 'First page',
    lastPage: 'Last page'
  },
  deleteModal: {
    closeLabel: 'Close delete confirmation dialog',
    title: 'Confirm delete',
    description: 'This cannot be undone.',
    confirm: 'Delete',
    cancel: 'Cancel',
    busy: 'Deleting...',
    question: 'Delete {itemName}?',
    trash: {
      title: 'Move to trash?',
      description: 'You can restore it from the trash later.',
      confirm: 'Move to trash',
      busy: 'Moving to trash...',
      question: 'Move “{itemName}” to the trash?'
    }
  },
  series: {
    title: 'Series',
    count: '{count} series',
    bookCountOne: '1 book',
    bookCountMany: '{count} books',
    emptyTitle: 'No series yet',
    emptyDescription: 'Open a book from the library, set a series name and number in its details, and it will be grouped here.',
    goToLibrary: 'Go to library',
    detailEmpty: 'No book on this shelf belongs to this series.',
    backToAll: 'All series',
    reorder: {
      edit: 'Edit order',
      title: 'Edit series order',
      hint: 'Drag books or use Alt+Up/Down. Saving renumbers the whole series in this order.',
      save: 'Save order',
      moveUp: 'Move {title} up',
      moveDown: 'Move {title} down',
      tooLarge: 'Series with more than {max} books cannot be reordered here.'
    }
  },
  readHistory: {
    title: 'Recently Read',
    empty: 'No reading history yet. Open a book in the reader to see it here.',
    clear: 'Clear history',
    clearing: 'Clearing...',
    loadFailed: 'Failed to load reading history',
    clearFailed: 'Failed to clear reading history'
  },
  trash: {
    title: 'Trash',
    loading: 'Loading trashed books...',
    empty: 'Trash is empty',
    emptyDescription: 'Books you move to the trash stay here until you restore them or delete them for good.',
    loadFailed: 'Failed to load trashed books',
    restoreFailed: 'Failed to restore book',
    permanentDeleteFailed: 'Failed to permanently delete book',
    restored: 'Restored “{title}” to {folder}.',
    restoredToTop: 'Restored “{title}” to the top level.',
    restoredElsewhere: 'Restored “{title}”.',
    columns: {
      title: 'Title',
      authors: 'Authors',
      originalFolder: 'Original folder',
      originalPath: 'Original path',
      deletedAt: 'Deleted at',
      actions: 'Actions'
    },
    actions: {
      restore: 'Restore',
      permanentDelete: 'Delete permanently'
    },
    permanentDelete: {
      title: 'Delete permanently',
      description: 'This permanently removes all data and cannot be undone.',
      confirm: 'Delete permanently',
      busy: 'Deleting permanently...'
    },
    emptyAll: {
      action: 'Empty trash',
      title: 'Empty trash',
      question: {
        one: 'Permanently delete the {count} book in the trash?',
        other: 'Permanently delete all {count} books in the trash?'
      },
      questionUnknownCount: 'Permanently delete everything in the trash? Some books are not listed above, but will also be removed.',
      description: 'This permanently removes all data and cannot be undone.',
      confirm: 'Empty trash',
      busy: 'Emptying...',
      close: 'Close',
      progressLabel: 'Empty trash progress',
      pending: 'Waiting to start...',
      running: 'Deleting books...',
      completed: 'The trash is now empty.',
      partiallyCompleted: 'Some books could not be deleted. Check the logs for details.',
      failed: 'Could not start deleting. The trash may be unreadable or locked.',
      startFailed: 'Failed to start emptying the trash',
      pollFailed: 'Lost track of the progress. Reload the page to see the current state.'
    }
  },
  downloads: {
    title: 'Downloaded Books',
    description: 'Books saved to this device for offline reading.',
    overview: {
      countLabel: 'Downloaded books',
      count: '{count} downloaded',
      totalSizeLabel: 'Total size',
      deviceStorageLabel: 'Device storage',
      storageFree: '{free} free'
    },
    list: {
      loading: 'Loading downloaded books...',
      loadFailed: 'Failed to load downloaded books',
      empty: 'No books downloaded yet.'
    },
    item: {
      remove: 'Remove download'
    },
    detail: {
      download: 'Download to device',
      downloading: 'Downloading...',
      remove: 'Remove download',
      retry: 'Retry download',
      downloadFailed: 'Failed to download book',
      sourceUnavailable: 'Cannot reach the shelf source. Check that the computer or NAS serving it is on.',
      notDownloaded: 'This book is not downloaded to this device, and its shelf cannot be reached. Check the network and that the computer or NAS serving the shelf is on, then try again.',
      sourceUnauthorized: 'The shelf source refused the credential. Update the token or password in Settings.'
    },
    removeConfirm: {
      title: 'Remove download',
      description: 'This removes the offline copy from this device. You can download it again anytime.',
      confirm: 'Remove download',
      busy: 'Removing...',
      failed: 'Failed to remove download'
    }
  },
  readerApp: {
    noBook: 'No book is open.',
    openBook: 'Open a book…',
    openFailed: 'That folder could not be opened as a book.'
  },
  reader: {
    pdf: {
      unreadable: 'This PDF could not be opened. The file may be damaged.',
      passwordProtected: 'This PDF is password-protected and cannot be opened here.',
      downloadOriginal: 'Download original',
      contents: 'Contents',
      noContents: 'No contents',
      noContentsHint: 'This PDF has no table of contents.',
      contentsUnreadable: 'Contents unavailable',
      entryUnavailable: 'Cannot be opened here',
      untitledEntry: 'Untitled'
    },
    epubOriginal: {
      navigation: 'Page navigation',
      contents: 'Contents',
      download: 'Download original',
      notice: 'The book may look different here than in an EPUB program.',
      locating: 'Working out positions in the book...',
      locationUnavailable: 'Position in the book is not available.',
      loading: 'Loading the original EPUB...',
      unreadable: 'This EPUB is damaged or not supported here. You can still download the original.',
      sectionFailed: 'That part of the book could not be shown. Try another part, or download the original.'
    },
    fileOnly: {
      message: 'This format can only be downloaded for now.',
      openDetail: 'Go to the book page to download it'
    },
    comic: {
      page: 'Page {page}',
      unavailable: 'Page {page} is unavailable. You can continue to the next page.',
      empty: 'This source has no pages.',
      choosePage: 'Choose page',
      hintLtr: 'Next: tap right, press →, or swipe left.',
      hintRtl: 'Next: tap left, press ←, or swipe right.',
      hintTtb: 'Scroll down to keep reading, or press → to move one screen.',
      pageSize: 'Page size',
      fitHeight: 'Fit height',
      fitWidth: 'Fit width',
      original: 'Original size',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      resetZoom: 'Zoom {zoom}%, reset to 100%',
      twoPages: 'Two pages',
      firstPageAlone: 'First page alone',
      setCover: 'Set as cover',
      coverSet: 'Page {page} is now the cover.',
    },
    seriesEnd: {
      label: 'End of book',
      finished: 'The End',
      position: '{name}: book {position} of {total}',
      continue: 'Continue reading',
      resume: 'Resume where you left off',
      last: 'This is the last book in the series.',
      openSeries: 'View series'
    },
    nextBook: 'Next book',
    title: 'Reader',
    progress: 'Progress: {percent}%',
    loadingContent: 'Loading content...',
    errors: {
      loadFailed: 'Failed to load reader data',
      unknown: 'Unknown error'
    },
    controls: 'Reading controls',
    controlsHint: 'Click the center for controls, or press Tab, then Enter',
    pagedControlsHint: 'Click the center for controls, or press Tab, then Enter · Click the sides to turn pages',
    chapterNavigation: 'Chapter navigation',
    previousChapter: 'Previous chapter',
    nextChapter: 'Next chapter',
    chapterPosition: 'Chapter {current} / {total}',
    actionsLabel: 'Reader actions',
    decreaseFontSize: 'Decrease font size',
    increaseFontSize: 'Increase font size',
    search: {
      open: 'Search in this book',
      label: 'Text to find in this book',
      placeholder: 'Find in this book',
      close: 'Close search',
      results: 'Search results',
      showResults: 'Show search results',
      hint: 'Searches the text of this book on this device.',
      searching: 'Searching…',
      none: 'Nothing in this book matches “{query}”.',
      count: 'Matches: {count}',
      limited: 'Showing the first {count} matches. Add more words to narrow the search.',
      previous: 'Previous match',
      next: 'Next match'
    },
    seek: {
      label: 'Position in the book',
      back: 'Return to where you were',
      forward: 'Forward again'
    },
    chooseFont: 'Choose reading font, theme and layout',
    fontDialog: {
      title: 'Reading font, theme and layout',
      description: 'Changes apply immediately and are saved on this device.',
      optionsLabel: 'Available reading fonts',
      close: 'Close font selection',
      done: 'Done',
      sample: 'A quiet place to read, between mountains and sea.',
      themeHeading: 'Reading theme',
      themeOptionsLabel: 'Reading themes',
      typography: {
        heading: 'Layout',
        reset: 'Reset layout',
        sampleFirst: 'A quiet place to read, between mountains and sea, with a lamp by the window and a pot of tea.',
        sampleSecond: 'Outside, the rain kept time with every page.',
        lineSpacing: {
          label: 'Line spacing',
          options: { compact: 'Compact', standard: 'Standard', relaxed: 'Relaxed' }
        },
        paragraphSpacing: {
          label: 'Paragraph spacing',
          options: { none: 'None', compact: 'Compact', standard: 'Standard', relaxed: 'Relaxed' }
        },
        firstLineIndent: {
          label: 'First-line indent',
          options: { none: 'None', 'two-characters': '2 characters' }
        },
        pageMargin: {
          label: 'Page margins',
          options: { narrow: 'Narrow', standard: 'Standard', wide: 'Wide' }
        },
        textAlign: {
          label: 'Alignment',
          options: { start: 'Left', justify: 'Justified' }
        }
      },
      marginBackdrop: {
        label: 'Show the shelf background beside the page',
        wideOnly: 'Shows when the window is wide enough to leave room beside the page.',
        chooseFirst: 'First choose a shelf background from the ⋯ menu of the library page.'
      },
      pageTurnHeading: 'Page turns',
      pageTurnLabel: 'Animate page turns',
      pagedLabel: 'Turn pages instead of scrolling',
      themes: {
        light: 'Light',
        sepia: 'Sepia',
        dark: 'Dark'
      },
      fonts: {
        system: {
          label: 'System serif',
          description: 'Keeps the current appearance; the exact font depends on the device.'
        },
        'noto-serif-tc': {
          label: 'Noto Serif TC',
          description: 'A consistent serif designed for comfortable long-form reading.'
        },
        'noto-sans-tc': {
          label: 'Noto Sans TC',
          description: 'A clear, consistent sans-serif reading font.'
        }
      }
    },
    showChapters: 'Show chapters',
    showBookDetail: 'Book details',
    chapterDialog: {
      title: 'Chapters',
      closeLabel: 'Close chapter dialog'
    },
    sections: {
      singleSectionTitle: 'Part 1'
    },
    imageUnavailable: 'Illustration unavailable',
    externalImage: {
      notDownloaded: 'This image is on the web and has not been downloaded.',
      download: 'Download external images'
    },
    autosaveFailed: 'Reading progress could not be saved. PlainShelf will retry automatically.',
    mobile: {
      gestureHint: 'Tap the center for controls · Swipe left or right to change chapters',
      pagedGestureHint: 'Tap the center for controls · Tap the sides or swipe to turn pages',
      stripGestureHint: 'Tap the page for controls · Scroll to keep reading',
      showGestureHint: 'Show reading gestures',
      firstSection: 'You are at the first chapter',
      lastSection: 'You are at the last chapter',
      backAgainToLeave: 'Press back again to leave the reader'
    }
  },
  shelfSource: {
    modeRemote: 'Another device',
    modeRemoteHelp: 'Another PlainShelf’s LAN share, or a NAS',
    modeQRHelp: 'Another PlainShelf’s LAN share shows it',
    pickPrompt: 'Where does the shelf live?',
    groupThisDevice: 'On this device',
    groupThisComputer: 'On this computer',
    groupThisBrowser: 'This browser',
    groupElsewhere: 'Read from elsewhere (read-only)',
    change: 'Change',
    optional: '(optional)',
    kindLabel: 'Source',
    plainshelf: 'Another PlainShelf',
    webdav: 'WebDAV',
    urlLabel: 'Shelf URL',
    urlPlaceholder: 'http://192.168.1.20:20001/dav/default_shelf/',
    urlHint: 'The address of the shelf folder: the one that contains books/. For another PlainShelf, the LAN share shows it.',
    tokenLabel: 'Token',
    usernameLabel: 'Username (optional)',
    passwordLabel: 'Password or token (optional)',
    secretHint: 'Kept in this device’s secure storage, never in the shelf list.',
    checking: 'Checking…',
    shelfFound: {
      one: 'Found {count} book.',
      other: 'Found {count} books.'
    },
    unauthorized: 'Wrong token: the source refused it.',
    unavailable: 'Cannot connect to the source.',
    checkFailed: 'Could not check that address. Make sure it starts with http:// or https:// and points to the shelf folder.',
    notAShelf: 'That address has no books/ folder, so it is not a PlainShelf shelf.',
    readOnlyHint: 'Opened read-only. Books can be downloaded to this device for offline reading.'
  },
  mobileShelfForm: {
    title: 'Add a shelf',
    modeServer: 'PlainShelf server',
    modePCloud: 'pCloud',
    modeLocal: 'Local shelf',
    modeLocalHelp: 'Kept in this app; works offline and can be edited',
    modeServerHelp: 'A server you run yourself',
    modePCloudHelp: 'A shelf folder in your pCloud account',
    modeQR: 'Scan or paste a LAN share to add them all',
    modeRemote: 'Another device',
    localHint: 'Kept in this app’s own storage and works offline. Uninstalling the app or removing the shelf deletes its books.',
    localNameRequired: 'Name the shelf first.',
    pcloud: {
      clientIdLabel: 'pCloud app key',
      clientIdPlaceholder: 'Your app key',
      clientIdHint: 'PlainShelf uses your own pCloud application. Create one in the pCloud developer console and paste its app key here.',
      clientIdRequired: 'Enter your pCloud app key first.',
      authorize: 'Authorize with pCloud',
      authorizing: 'Waiting for approval…',
      cancel: 'Cancel',
      authorized: 'Authorized ({host}).',
      authorizedAccount: 'Authorized account: {account} ({host}).',
      shelfRootLabel: 'Shelf folder',
      shelfRootPlaceholder: '/PlainShelf/default-shelf',
      shelfRootHint: 'The folder on pCloud that holds your shelf, the one containing books/.',
      shelfRootRequired: 'Enter the shelf folder first.',
      picker: {
        browse: 'Browse pCloud…',
        title: 'Choose the shelf folder',
        breadcrumbLabel: 'Folder path',
        rootLabel: 'pCloud',
        up: '↰ Up one level',
        loading: 'Loading…',
        empty: 'This folder has no sub-folders.',
        retry: 'Try again',
        currentPath: 'Selected: {path}',
        isShelf: 'This folder is a shelf: it contains books/.',
        notShelf: 'This folder has no books/, so it cannot be picked. Open the folder that contains it.',
        confirm: 'Use this folder',
        cancel: 'Cancel'
      },
      verify: 'Check shelf',
      verifying: 'Checking…',
      shelfFound: {
        one: 'Found {count} book.',
        other: 'Found {count} books.'
      },
      notAShelf: 'That folder has no books/ directory, so it is not a PlainShelf shelf.',
      verifyRequired: 'Check the shelf before saving.'
    },
    serverUrlLabel: 'Server URL',
    serverUrlPlaceholder: 'http://192.168.1.10:20000',
    tokenLabel: 'Access token (optional)',
    tokenPlaceholder: 'Only if the server sets protect_read',
    tokenHint: 'Browsing and reading work without a token. Read history and reading time are recorded on this device either way. Add one only if the server has protect_read enabled.',
    loadShelves: 'Load library',
    loadingShelves: 'Connecting…',
    shelfLabel: 'Shelf',
    shelfPlaceholder: 'Select a shelf',
    shelfLoadFirst: 'Load the library first',
    save: 'Add shelf',
    saveEdit: 'Save',
    saving: 'Saving…',
    serverUrlRequired: 'Enter a server URL first.',
    serverUrlInvalid: 'That is not a server URL. Enter one such as http://192.168.1.10:20000.',
    serverUnreachable: 'Cannot reach the server. Check the address and port, that the computer running it is on, and that both devices are on the same network.',
    serverUnauthorized: 'The server refused the access token. Check the token above and load the library again.',
    serverHostRefused: 'The server does not accept this host name. Use its IP address, or add the name to allowed_origins on the server.',
    serverFailed: 'The server reported an error. Try again in a moment; if it keeps failing, check the PlainShelf log on the server.',
    serverNotPlainShelf: 'No PlainShelf server answered at that address. Check the address and port.',
    shelfRequired: 'Select a shelf to continue.',
    editTitle: 'Edit shelf',
    nameLabel: 'Name',
    namePlaceholder: 'Living room server',
    nameHint: 'What this shelf is called on this device.',
    cancel: 'Cancel',
    retargetHint: 'Changing where this shelf lives leaves books already downloaded from it stranded on this device.'
  },
  mobileShelves: {
    title: 'Shelves',
    description: 'Every library this device can open. One is in use at a time; switching restarts the app.',
    add: 'Add a shelf',
    edit: 'Edit',
    remove: 'Remove',
    active: 'In use',
    use: 'Use this shelf',
    removeTitle: 'Remove {name}?',
    removeDescription: 'Books downloaded from this shelf are deleted from the device. Reading progress and history are kept, so adding it back later picks up where you left off.',
    removeLocalDescription: 'Every book on this shelf is permanently deleted from the device. This cannot be undone.',
    localDetail: 'Stored on this device',
    export: 'Export',
    exported: 'Exported. Unzipped, the backup opens as a shelf in the desktop app or server.',
    lastExport: 'Last exported {time}',
    neverExported: 'Not backed up yet',
    localUninstallWarning: 'Local shelves are deleted with the app. Export them to a zip before uninstalling, or keep the app’s data when the system asks.',
    restoreTitle: 'Restore from a backup?',
    restoreDescription: 'If you exported a local shelf to a zip before, you can restore it on this device.',
    restoreZip: 'Restore from a backup zip',
    restoreSkip: 'Skip',
    importZip: 'Import from zip',
    imported: 'Imported as a new shelf, “{name}”.',
    importedName: 'Imported shelf',
    errorBusy: 'Background tasks are still running. Please try again shortly.',
    errorNotShelf: 'This zip is not a PlainShelf shelf: it has no books/ folder.',
    errorUnsafePath: 'This zip has paths that point outside the shelf, so it was not imported.',
    errorTooLarge: 'This zip is, or unpacks to, more than 512 MiB, the import limit.',
    errorNotZip: 'This file is not a zip.',
    removeConfirm: 'Remove',
    removeCancel: 'Keep it',
    lanShare: {
      title: 'Share on local network',
      description:
        'Lets another device on this Wi-Fi read the ticked shelves, read-only, with the address and token below. A notification stays while sharing; it stops by itself after {minutes} minutes without a read or when the network changes. Off, the app opens no network port.',
      shelvesLabel: 'Shelves to share',
      start: 'Start sharing',
      stop: 'Stop sharing',
      urlLabel: 'Address',
      tokenLabel: 'Token',
      ended: 'Sharing stopped: {reason}',
      noWifi: 'Connect to Wi-Fi first: sharing works only on a local network.'
    }
  },
  importNotification: {
    title: 'Import finished',
    books: {
      one: 'Imported {count} book.',
      other: 'Imported {count} books.'
    },
    booksWithFailures: {
      one: 'Imported {count} book, {failed} failed.',
      other: 'Imported {count} books, {failed} failed.'
    },
    shelves: {
      one: 'Added {count} shelf.',
      other: 'Added {count} shelves.'
    },
    shelvesWithFailures: {
      one: 'Added {count} shelf, {failed} failed.',
      other: 'Added {count} shelves, {failed} failed.'
    }
  },
  libraryForms: {
    editBook: {
      title: 'Edit metadata',
      closeLabel: 'Close metadata editor',
      basicInfo: 'Basic info',
      titleLabel: 'Title',
      titlePlaceholder: 'Book title',
      authorsLabel: 'Authors (comma separated)',
      authorsPlaceholder: 'Author A, Author B',
      organization: 'Organization',
      nsfw: {
        label: 'Adult content',
        help: 'While "Show adult content" is off in Settings, a marked book is not served at all — it disappears from the library until the setting is turned back on.',
        fromFolder:
          'Marked by the folder rule "{path}" in shelf.json, which marks every book below it. Edit that file to change it, or move the book out of the folder.',
        fromFolderReason:
          'Marked by the folder rule "{path}" in shelf.json: {reason}. Edit that file to change it, or move the book out of the folder.'
      },
      publishedAt: 'Published At',
      series: {
        label: 'Series',
        nameLabel: 'Series name',
        namePlaceholder: 'Series name',
        indexLabel: 'Number in series',
        indexPlaceholder: 'No.',
        help: 'Pick an existing series to keep the spelling consistent. A number like 1.5 places a side story between volumes. Clear the name to remove the book from its series.',
        nameRequired: 'Enter a series name, or clear the number.',
        indexInvalid: 'Enter a number of 0 or more for this book\'s place in the series.'
      },
      languageLabel: 'Language',
      starRating: 'Star rating',
      starValueOne: '1 star',
      starValueMany: '{count} stars',
      clearRating: 'Clear',
      tags: 'Tags',
      tagsPlaceholder: 'Type a tag and press Enter',
      tagsHelp: 'Press Enter or comma to add tags. Click × to remove.',
      removeTag: 'Remove tag {tag}',
      comment: 'Comment',
      commentPlaceholder: 'Notes about this book',
      commentHelp: 'Markdown and basic HTML are rendered on the detail page. What is saved is the text you typed.',
      commentPreviewShow: 'Show preview',
      commentPreviewHide: 'Hide preview',
      commentPreviewLabel: 'Comment preview',
      commentPreviewEmpty: 'Nothing to preview yet.',
      identifiers: 'Identifiers',
      identifierKeyPlaceholder: 'isbn',
      identifierValuePlaceholder: '9787020002207',
      identifierKeyLabel: 'Identifier key {index}',
      identifierValueLabel: 'Identifier value {index}',
      removeIdentifier: 'Remove identifier {name}',
      addIdentifier: 'Add identifier',
      save: 'Save metadata',
      saving: 'Saving...',
      discard: {
        title: 'Discard unsaved changes?',
        message: 'You have unsaved changes. Discard them?',
        confirm: 'Discard',
        cancel: 'Keep editing'
      },
      loading: 'Loading book metadata...',
      loadFailed: 'Failed to load metadata',
      saveFailed: 'Failed to save metadata',
      conflict: 'This book was changed somewhere else after you opened it, so nothing was saved. Your edits are still in the form. Keep them to save only the fields you changed on top of the latest details, or reload to replace them with the latest details.',
      conflictKeep: 'Keep my changes and save again',
      conflictReload: 'Reload latest details',
      overwrite: {
        title: 'Replace the other changes?',
        message: 'These fields were also changed somewhere else. Saving replaces those values with yours.',
        confirm: 'Save my values',
        theirs: 'Saved elsewhere: {value}',
        mine: 'Yours: {value}',
        empty: '(empty)',
        marked: 'Marked',
        notMarked: 'Not marked',
        fields: {
          title: 'Title',
          authors: 'Authors',
          published_at: 'Published At',
          series: 'Series',
          nsfw: 'Adult content',
          star: 'Star rating',
          language: 'Language',
          tags: 'Tags',
          comment: 'Comment',
          identifiers: 'Identifiers'
        }
      }
    },
    newBook: {
      title: 'New empty book',
      closeLabel: 'Close new empty book dialog',
      description: 'Create a new empty TXT book with title only.',
      titleLabel: 'Book Title',
      titlePlaceholder: 'Enter book title',
      create: 'Create',
      creating: 'Creating...',
      createFailed: 'Failed to create empty book.'
    },
    importBook: {
      title: 'Import Book',
      done: 'Done',
      startReading: 'Start reading',
      closeLabel: 'Close import dialog',
      description:
        'Upload a TXT, Markdown, EPUB, FB2, CBZ or PDF file to create a new book entry, or drag-and-drop files here. Kindle, KEPUB, CBR, CB7, CBT, DJVU and DOCX files are only kept: you can download them again, but not read them in PlainShelf.',
      descriptionMobile:
        'Choose TXT, Markdown, EPUB, FB2, CBZ or PDF files to create new book entries. Kindle, KEPUB, CBR, CB7, CBT, DJVU and DOCX files are only kept: you can download them again, but not read them in PlainShelf.',
      fileLabel: 'Book File',
      advanced: 'Advanced: conversion for this import',
      groups: {
        count: {
          one: '{count} file',
          other: '{count} files'
        },
        original: 'Original',
        reading: 'Read as',
        kept: 'Kept unchanged',
        asText: 'Saved as text',
        originalOnly: 'Kept only',
        notReadable: 'Cannot be read in PlainShelf, only downloaded',
        readDirectly: 'Read directly',
        toPages: 'Comic pages',
        toPagesOrMarkdown: 'Comic pages, or Markdown when it has none',
        toMarkdown: 'Text with its chapters (Markdown)',
        toPlain: 'Plain text'
      },
      skipped: {
        title: 'Not supported, will not be imported',
        supported: 'Supported types: {extensions}'
      },
      convertTo: 'Convert to',
      presetMarkdown: 'Markdown (chapter headings)',
      presetPlain: 'Plain text',
      presetImages: 'Comic pages (images)',
      imagesHint:
        'Each page image becomes a comic page, and cover pages are skipped. Import fails if any page contains text.',
      plainHint:
        'Plain text has no chapter navigation or Markdown illustrations. You can create a chapterized Markdown source afterwards without changing this TXT source.',
      includeDescription: 'Put the book description at the start of the text',
      selectedFiles: 'Selected Files',
      fileStatus: 'Status:',
      targetShelf: 'Books are added to the shelf “{name}”.',
      submit: 'Import',
      retry: 'Retry unfinished files',
      submitting: 'Importing...',
      progress: 'Importing {current} of {total}: {filename}',
      abort: 'Abort',
      aborting: 'Aborting...',
      statuses: {
        pending: 'Pending',
        importing: 'Importing',
        success: 'Imported',
        failed: 'Failed',
        cancelled: 'Cancelled'
      },
      errors: {
        noFiles: 'Please choose at least one book file.',
        unsupportedExtension: 'This file type cannot be imported. Supported types: {extensions}.',
        damaged: 'This file is damaged or is not a valid {format} file. Download or copy it again, then import the new copy.',
        tooLarge: 'This file is over the {limit_mb} MB import limit. Split it or use a smaller version.',
        contentTooLarge: 'This file holds more pages or data than PlainShelf can import. Split it into smaller files.',
        notComic: 'This EPUB cannot be turned into comic pages. Convert it to Markdown or plain text instead.',
        encoding: 'PlainShelf cannot read the text encoding of this file ({encoding}). Save it as UTF-8, then import it again.',
        unknown: 'This file could not be imported. Please try again.',
        allFailed: 'Import failed.',
        someFailed: {
          one: '{count} file failed.',
          other: '{count} files failed.'
        },
        cancelled: 'Import cancelled.'
      },
      results: {
        one: 'Imported 1 book.',
        skipped: {
          one: 'Skipped {count} unsupported file: {files}',
          other: 'Skipped {count} unsupported files: {files}'
        },
        notConverted: {
          one: '{count} file could not be converted, so only the original was kept: {files}. The book page says why.',
          other: '{count} files could not be converted, so only the originals were kept: {files}. Each book page says why.'
        },
        many: 'Imported {count} books.',
        partial: 'Imported {count} of {total} books.'
      }
    }
  },
  sources: {
    list: {
      title: 'Sources',
      total: '{count} total',
      create: 'New',
      creating: 'Creating...',
      loading: 'Loading sources...',
      empty: 'No sources yet.',
      listLabel: 'Book sources',
      current: 'Current',
      delete: 'Delete',
      deleteLabel: 'Delete source {name}'
    },
    format: {
      legacy: 'Legacy'
    },
    formatActions: {
      manualMarkdown: 'Manual TXT → MD',
      regexMarkdown: 'Regex → MD',
      noChapters: 'The default pattern finds no chapter headings; give Regex → MD a pattern that matches yours.',
      lineCountMarkdown: 'Fixed lines → MD',
      plainText: 'Create plain-text source',
      plainTextHelp: 'Heading hierarchy and chapter navigation will be lost.'
    },
    derive: {
      presetLabel: 'Convert to',
      presetMarkdown: 'Markdown (chapter headings)',
      presetPlain: 'Plain text',
      presetImages: 'Comic pages (images)',
      includeDescription: 'Put the book description at the start',
      setCurrent: 'Read the new source from now on',
      convert: 'Convert the original',
      splitPages: 'Split the pages again',
      busy: 'Converting...'
    },
    externalImages: {
      button: 'External images {count}',
      title: 'External images',
      intro: {
        one: 'This source shows {count} image from another website. Download it to keep it with the book.',
        other: 'This source shows {count} images from other websites. Download them to keep them with the book.'
      },
      ipNotice: 'Downloading connects to the sites above, and they will see your IP address.',
      siteCount: {
        one: '{count} image',
        other: '{count} images'
      },
      download: {
        one: 'Download {count} image',
        other: 'Download {count} images'
      },
      progress: '{done} of {total} processed',
      currentSite: 'Downloading from {host}',
      cancelDownload: 'Cancel download',
      downloaded: {
        one: '{count} image downloaded. Apply to store it in this book.',
        other: '{count} images downloaded. Apply to store them in this book.'
      },
      noneDownloaded: 'No image could be downloaded.',
      failed: {
        one: '{count} image was not downloaded. Choose what happens to its link.',
        other: '{count} images were not downloaded. Choose what happens to their links.'
      },
      places: '{chapter}, used {count} times in this source',
      keep: 'Keep link',
      delete: 'Delete',
      keepAll: 'Keep all',
      deleteAll: 'Delete all',
      retry: 'Try again',
      notAppliedYet: 'The book does not change until you apply.',
      close: 'Close',
      apply: 'Apply: store {stored}, delete {deleted}',
      applying: 'Saving...',
      reasons: {
        EXTERNAL_IMAGE_NOT_IN_SOURCE: 'This source no longer contains the link',
        EXTERNAL_IMAGE_INVALID_URL: 'The link does not lead to a web address',
        EXTERNAL_IMAGE_BLOCKED: 'The address is on a private network, so PlainShelf does not connect to it',
        EXTERNAL_IMAGE_NOT_FOUND: 'The image no longer exists (404)',
        EXTERNAL_IMAGE_REFUSED: 'The site refused to send the image',
        EXTERNAL_IMAGE_TIMEOUT: 'The site took too long to respond',
        EXTERNAL_IMAGE_UNREACHABLE: 'The site cannot be reached',
        EXTERNAL_IMAGE_TOO_LARGE: 'The image is larger than 20 MB',
        EXTERNAL_IMAGE_UNSUPPORTED_TYPE: 'Not a JPG, PNG, WebP or GIF image',
        unknown: 'The download failed'
      },
      errors: {
        changed: 'This source was changed elsewhere, so nothing was saved. Reload the page and download again.',
        apply: 'The images could not be saved. The book text is unchanged.',
        unconfirmed: 'The connection dropped while saving. Reload the page to see whether the changes were saved.'
      }
    },
    fileSource: {
      readOnly: 'Original file kept as imported',
      notice: 'This source keeps the original file as it was imported. It cannot be edited or converted here.',
      fb2Notice: 'This source keeps the original FB2 file as it was imported. It cannot be edited; the reader opens a source converted from it.',
      archiveNotice: 'This source keeps the original EPUB or CBZ file as it was imported. The book is read from a source made from it, so this one cannot be edited or made current.'
    },
    editor: {
      loading: 'Loading source...',
      noSelection: 'Select a source to start editing.',
      dirty: 'Unsaved changes',
      clean: 'No pending changes',
      setCurrent: 'Set as current',
      settingCurrent: 'Setting...',
      contentLabel: 'Source content',
      find: {
        groupLabel: 'Find and replace',
        toggle: 'Find',
        findLabel: 'Find',
        findPlaceholder: 'Search text',
        replaceLabel: 'Replace',
        replacePlaceholder: 'Replace with',
        scopeLabel: 'Scope',
        scopeSection: 'Current chapter',
        scopeSource: 'Whole source',
        caseSensitive: 'Match case',
        wholeWord: 'Whole word',
        regexp: 'Regular expression',
        previous: 'Prev',
        next: 'Next',
        replace: 'Replace',
        replaceAll: 'Replace all',
        noMatches: 'No matches.',
        matchOrdinal: 'Match {ordinal} of {total}.',
        matchCount: '{total} matches.',
        replacedOne: 'Replaced 1 occurrence.',
        replacedMany: 'Replaced {count} occurrences.',
        replacedOneNoneRemain: 'Replaced 1 occurrence. No matches remain.',
        replacedOneThenMatch: 'Replaced 1 occurrence. Match {ordinal} of {total}.',
        replacedOneThenCount: 'Replaced 1 occurrence. {total} matches.',
        invalidRegexp: 'That regular expression is not valid.',
        announce: {
          currentMatch: 'Current match',
          onLine: 'on line',
          replacedOnLine: 'replaced match on line $',
          replacedMatches: 'replaced $ matches'
        }
      }
    },
    pages: {
      title: 'Pages',
      direction: 'Reading direction',
      ltr: 'Left to right',
      rtl: 'Right to left',
      ttb: 'Top to bottom (strip)',
      addAtEnd: 'Add pages at end',
      addAfter: 'Add pages after page {number}',
      count: {
        one: '{count} page',
        other: '{count} pages'
      },
      saving: 'Saving...',
      autosave: 'Page changes save immediately',
      hint: 'Drag pages to reorder them. Select a page to add new pages after it.',
      pageLabel: 'Page {number}',
      missing: 'Missing page',
      moveEarlier: 'Move earlier',
      moveLater: 'Move later',
      delete: 'Delete page',
      removeMissing: 'Remove missing page',
      deleteTitle: 'Delete page',
      deleteConfirm: 'Delete',
      deleteQuestion: 'Delete this page and its image file?',
      removeMissingQuestion: 'Remove this missing page from the list?',
      empty: 'This source has no pages yet.',
      unlistedTitle: 'Not in the page list',
      unlistedHelp: 'These images are in the source folder but not in the reading order.',
      addToList: 'Add to end',
      reload: 'Reload pages',
      errors: {
        load: 'Failed to load pages.',
        save: 'Failed to save the page order.',
        add: 'Failed to add the page.',
        delete: 'Failed to delete the page.',
        direction: 'Failed to change the reading direction.',
        conflict: 'The page list changed since it was loaded. Reload it before editing again.'
      }
    },
    conversion: {
      confirm: 'Create source',
      busy: 'Creating...',
      titles: {
        manualMd: 'Create chapterized Markdown source',
        regexMd: 'Convert title lines to chapters',
        lineCountMd: 'Split into fixed-size chapters',
        plainText: 'Create plain-text source'
      },
      descriptions: {
        manualMd:
          'Copy the current TXT source into a Markdown draft. You can add H2 chapters in the source editor after creation.',
        regexMd: 'Matching title lines will be rewritten as Markdown H2 headings.',
        lineCountMd: 'An H2 “Part N” heading will be inserted at every previewed boundary.',
        plainText:
          'Markdown markers will be removed. Heading hierarchy and chapter navigation will be lost.'
      },
      patternLabel: 'Chapter title regular expression',
      patternHelp: 'Capture group 1 becomes the H2 title. Without a capture group, the full match is used.',
      lineCountLabel: 'Lines per chapter',
      previewTitle: 'Preview',
      emptySource: '(empty source)',
      setCurrent: 'Set the new source as current',
      summaries: {
        manualMdOne: 'The Markdown draft contains 1 H2 chapter initially.',
        manualMdMany: 'The Markdown draft contains {count} H2 chapters initially.',
        regexMd: '{count} H2 chapter headings will be created.',
        lineCountMd: '{count} H2 chapter headings will be inserted.',
        plainText: 'A single unstructured TXT section will be created.'
      },
      hints: {
        enterPattern: 'Enter a regular expression to preview the chapters it would create.',
        noMatches: 'No chapter title lines matched. Try a different pattern.'
      },
      errors: {
        invalidLineCount: 'Lines per chapter must be a positive number.',
        previewFailed: 'Unable to preview this conversion.'
      }
    },
    page: {
      title: 'Edit Sources',
      back: 'Back',
      save: 'Save',
      saveDirty: 'Save*',
      saving: 'Saving...',
      loading: 'Loading sources...',
      panelsLabel: 'Source editor panels',
      paneSources: 'Sources',
      paneEditor: 'Editor',
      paneChapters: 'Chapters',
      discard: {
        title: 'Discard unsaved changes?',
        message: 'You have unsaved changes. Discard them?',
        confirm: 'Discard',
        cancel: 'Keep editing'
      },
      deleteSource: {
        title: 'Delete source?',
        confirm: 'Delete',
        question: 'Are you sure you want to delete source {name}? This action cannot be undone.',
        dirtyWarning: 'You have unsaved changes that will be lost.',
        archiveWarning: 'This is the original file. Once it is deleted, the book can no longer be converted from it again.'
      },
      renameChapter: {
        title: 'Rename chapter',
        confirm: 'Rename',
        titleLabel: 'Chapter title'
      },
      mergeChapter: {
        title: 'Merge chapter?',
        confirm: 'Merge',
        question: 'Remove the H2 heading “{title}” and merge its text with the adjacent section?'
      },
      messages: {
        sourceSaved: 'Source saved.',
        currentUpdated: 'Current source updated.',
        derivedCreated: 'Derived source created.',
        imagesSaved: 'External images updated.'
      },
      errors: {
        loadSources: 'Failed to load sources',
        loadContent: 'Failed to load source content',
        save: 'Failed to save source',
        setCurrent: 'Failed to set current source',
        create: 'Failed to create source',
        createDerived: 'Failed to create derived source',
        derive: 'Failed to convert the original',
        delete: 'Failed to delete source'
      }
    },
    chapters: {
      title: 'Chapters',
      chapterCount: {
        one: '{count} chapter',
        other: '{count} chapters'
      },
      add: 'Add',
      allMarker: 'All',
      wholeSource: 'Whole source',
      rename: 'Rename',
      merge: 'Merge',
      empty: 'No chapters yet.'
    }
  },
  notFound: {
    title: 'Page not found',
    description: 'There is nothing at this address. It may have been renamed, or the link may be out of date.',
    backToLibrary: 'Back to the library'
  }
} as const;

export default en;
