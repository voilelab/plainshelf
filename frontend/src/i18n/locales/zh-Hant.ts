const zhHant = {
  mobileQR: {
    scan: '掃描區網分享 QR code',
    pasteLabel: '或貼上在分享端複製的分享內容',
    open: '開啟匯入的書架',
    unavailable: '此裝置無法掃描 QR code，請在下方貼上分享內容，或手動輸入網址與 token。',
    failed: '掃描失敗。請允許相機權限、檢查相機後重試，或手動輸入網址與 token。',
    invalid: '這不是完整的區網分享內容。請在分享端重新複製分享內容或顯示 QR code，再試一次。',
    unsupportedVersion: '這份分享來自不同版本的 PlainShelf。請把兩台裝置的 PlainShelf 都更新後，重新分享一次。',
    pairTitle: '或用配對碼',
    pairHelp: '在電腦的「分享到區網」按「配對新裝置」，再輸入它的位址和顯示的配對碼。',
    pairAddress: '分享端位址',
    pairCode: '配對碼',
    pair: '配對',
    pairWrongCode: '配對碼錯誤。請核對電腦上的碼再試一次；錯太多次碼會作廢。',
    pairNotWaiting: '這個位址沒有等待中的配對碼，可能已過期、用過或作廢。請在電腦上按「配對新裝置」取得新碼。',
    pairUnreachable: '連不到這個位址的分享端。請確認兩台裝置在同一個網路。',
    pairAddressInvalid: '請輸入分享端的 IP 位址，例如 192.168.1.20:20001。',
    pairCodeInvalid: '配對碼是 6 位數字。',
    pairFailed: '這個位址有回應，但不是可以使用的分享。請確認它和分享端顯示的位址相同，再到分享端按「配對新裝置」重試。',
    previewHelp: '確認後會把新書架加為唯讀來源。這台裝置上已有的書架會保留名稱和下載的書，只換成新 token。每個書架都會先檢查，失敗的保持原樣。',
    willAdd: '新增',
    willReplaceToken: '更換 token',
    tokenReplaced: '已更新 token'
  },
  mobileReconnect: {
    title: '重新連線「{name}」',
    help: '分享端電腦重裝過、IP 位址變了或換過 token 時，在這裡取得新的連線資料。書架名稱和下載的書都會保留。',
    previewHelp: '這台裝置上的這些書架會換成新 token。每個書架都會先檢查，失敗的保留舊 token。',
    confirm: '更新 token',
    open: '開啟書架',
    manual: '手動輸入 token',
    savedAddress: '已儲存的位址',
    newAddress: '新位址',
    comparing: '正在比對新位址的書和上次的書單…',
    sameShare: 'token 和書架 ID 都與已儲存的相同，是同一個分享換了位址。',
    overlap: 'token 不同，但這個書架上次的 {saved} 本書中，有 {shared} 本也在新位址。確定是自己的電腦再更新；書架如果整個複製到另一台電腦，看起來也會一樣。',
    different: '這個書架上次的 {saved} 本書中，只有 {shared} 本在新位址，看起來是 ID 相同的另一個書架。沒有做任何變更。請改為新增書架。',
    differentNoneShared: '這個書架上次的 {saved} 本書都不在新位址，看起來是 ID 相同的另一個書架。沒有做任何變更。請改為新增書架。',
    noSavedBooks: 'token 不同，而且這台裝置沒有這個書架的書單可以比對。確定是同一個書架再更新。',
    emptyShelf: 'token 不同，而且新位址的書架沒有書可以比對。確定是同一個書架再更新。',
    moveHelp: '更新後會保留書架名稱、下載的書，以及閱讀位置、閱讀紀錄和統計。',
    confirmMove: '更新位址',
    addressUpdated: '已更新位址',
    compareFailed: '無法比對新位址的書。沒有做任何變更。',
    moveFailed: '無法更新位址。書架仍使用原本的位址、token 和下載的書。',
    occupied: '這台裝置已經有新位址的下載，所以沒有做任何變更。請開啟該位址的書架，或移除它的下載後再試一次。',
    notShared: '這個分享不包含這個書架。請確認選對電腦，並且已在「分享到區網」勾選這個書架。'
  },
  desktopReconnect: {
    help: '分享端電腦換過 token 或位址變了時，在這裡輸入新的連線資料。書架名稱、閱讀位置和閱讀紀錄都會保留。',
    shareText: '在分享端電腦複製的分享內容',
    useManual: '手動輸入網址和 token',
    useShareText: '改為貼上分享內容',
    close: '關閉重新連線',
    listed: '清單上已有另一個書架使用這個網址。沒有做任何變更。',
    failed: '無法更新連線。書架仍使用原本的網址和 token。',
    done: '已重新連線「{name}」。'
  },
  mobileLanFinder: {
    title: '這個網路上的分享',
    searching: '正在尋找這個網路上的 PlainShelf 分享…',
    none: '找不到分享。有些網路會阻擋裝置互相發現。請在下方輸入網址，或返回改用「掃描 QR code 或貼上分享內容」。',
    failed: '這台裝置無法搜尋網路。請在下方輸入網址，或返回改用「掃描 QR code 或貼上分享內容」。',
    pick: '使用 {address}',
    addShelfId: '在網址最後補上分享端顯示的書架 ID，再輸入 token。'
  },
  app: {
    name: 'PlainShelf',
    mockModeBadge: '模擬 API 模式',
    startupError: {
      title: 'PlainShelf 無法啟動',
      description: '啟動 app 時發生錯誤。重新載入可能就能恢復；若持續發生，請回報下方的訊息。',
      reload: '重新載入'
    },
    renderError: {
      title: '這個頁面停止回應',
      description: '繪製這個頁面時發生錯誤。重新載入通常就能恢復。',
      reload: '重新載入'
    }
  },
  errorIncident: {
    label: '事件編號',
    copy: '複製',
    copied: '已複製',
    dismiss: '關閉事件編號'
  },
  toast: {
    label: '通知',
    dismiss: '關閉通知'
  },
  security: {
    lanNotice: {
      title: '同一網路上的人都能使用這個書架。',
      body: 'PlainShelf 沒有帳號密碼；同一網路上的人都能看到並修改你的書。只在信任的網路開啟。',
      docsLink: '這代表什麼',
      dismiss: '知道了'
    },
    insecureWarning: {
      title: 'API 未啟用驗證',
      body: '任何能連到這個位址的裝置，都可以讀取、修改、刪除你的整個書庫。',
      docsLink: '如何保護',
      collapse: '收合',
      expand: '顯示安全警示',
      badge: 'API 無驗證'
    }
  },
  language: {
    label: '語言',
    en: 'English',
    zhHant: '繁體中文',
    book: {
      unspecified: '未指定',
      zhHant: '中文（繁體）',
      zhHans: '中文（簡體）',
      ja: '日文',
      ko: '韓文',
      en: '英文',
      custom: '自訂...',
      customPlaceholder: '例如 zh-TW, zh-HK, fr, de',
      help: '建議使用 en、ja、ko、zh-Hant、zh-Hans 這類語言代碼；也可填 zh-TW 這類地區代碼。',
      invalidTag: '語言格式不正確，請使用 en、ja、zh-Hant、zh-TW 這類格式。'
    }
  },
  common: {
    back: '返回',
    retry: '重試',
    cancel: '取消',
    confirm: '確認',
    working: '處理中…',
    closeDialog: '關閉對話框',
    prev: '上一頁',
    next: '下一頁',
    page: '第 {page} / {total} 頁',
    inFolder: '（在 {folder}）',
    taskStartFailed: '啟動工作失敗',
    taskPollFailed: '讀取工作進度失敗',
    decrease: '減少{label}',
    increase: '增加{label}'
  },
  layout: {
    expandSidebar: '展開側欄',
    collapseSidebar: '收合側欄',
    railNavLabel: '側邊欄導覽',
    foldersNavLabel: '資料夾',
    openMenu: '開啟選單',
    closeMenu: '關閉選單',
    desktopHistoryNavigation: '桌面版歷史導覽',
    previousPage: '上一頁',
    nextPage: '下一頁',
    sections: {
      library: '書庫',
      folders: '資料夾',
      manage: '管理'
    },
    sectionToggleLabels: {
      library: '切換側欄書庫區塊',
      folders: '切換側欄資料夾區塊',
      manage: '切換側欄管理區塊'
    },
    folderOrder: {
      up: '上移',
      down: '下移',
      failed: '未能儲存完整順序。已重新讀取儲存結果，請重試排序。',
      reloadFailed: '未能重新讀取儲存結果。請重新載入資料夾後再試。'
    },
    createFolder: {
      add: '新增資料夾',
      title: '新增資料夾',
      nameLabel: '資料夾名稱',
      namePlaceholder: '資料夾名稱',
      closeLabel: '關閉新增資料夾對話框',
      invalidName: '資料夾名稱不得為空，也不能包含 /。',
      creating: '建立中...',
      create: '建立',
      loadingFolders: '載入資料夾中...',
      iconLabel: '圖示',
      iconFailed: '資料夾已建立，但圖示無法儲存：{message}'
    },
    folderIcon: {
      shortAction: '更換圖示',
      title: '「{name}」的圖示',
      label: '資料夾圖示',
      default: '預設',
      save: '儲存',
      saving: '儲存中...',
      closeLabel: '關閉資料夾圖示對話框',
      conflict: '這個資料夾的設定已在別處變更，已重新載入。請再選一次圖示。',
      failed: '資料夾圖示儲存失敗'
    },
    deleteFolder: {
      title: '刪除資料夾',
      shortAction: '刪除',
      description: '若資料夾內仍有書籍或子資料夾，刪除會失敗。',
      failed: '刪除資料夾失敗',
      notEmpty: '此資料夾尚未清空，無法刪除。\n請先移出書籍並刪除子資料夾。',
      notEmptyEntries:
        '此資料夾尚未清空，無法刪除。裡面還有：\n{entries}\nPlainShelf 不會顯示的項目（例如 .gitkeep）需要到磁碟上的書架資料夾中手動刪除。',
      moreEntries: '…還有 {count} 項'
    },
    renameFolder: {
      shortAction: '改名',
      title: '重新命名資料夾',
      nameLabel: '資料夾名稱',
      placeholder: '資料夾名稱',
      help: '目前名稱：{folderName}',
      confirm: '重新命名',
      renaming: '重新命名中...',
      closeLabel: '關閉重新命名資料夾對話框',
      invalid: '資料夾名稱不得為空，也不能包含 /。',
      failed: '重新命名資料夾失敗'
    },
    moveFolder: {
      failed: '移動資料夾失敗。請將資料夾拖曳到既有的目標資料夾上。',
      moved: '已將「{name}」移入「{target}」。',
      movedToTop: '已將「{name}」移到最上層。',
      undo: '復原',
      undoFailed: '無法把資料夾移回原處。',
      undoShelfChanged: '目前開啟的是另一個書架，資料夾沒有移回原處。'
    },
    folderReveal: {
      title: '要讓隱藏的內容變成可見嗎？',
      bookCount: '這個資料夾被標記為成人內容，這次變更會讓它脫離該標記，{count} 本原本隱藏的書會變成可見。',
      folderOnly: '這個資料夾被標記為成人內容，這次變更會讓它脫離該標記，資料夾本身會變成可見。',
      note: '標記寫在 shelf.json，PlainShelf 只讀不寫。想保留標記請改編輯那個檔案。',
      confirm: '仍要變更',
      transferHeld: '這次轉移正在等你確認是否可以讓隱藏的內容變成可見。'
    },
    openFolder: {
      shortAction: '開啟資料夾',
      failed: '開啟資料夾失敗。'
    },
    transferFolder: {
      shortAction: '轉移到其他書架…',
      title: '將資料夾轉移到其他書架',
      description: '將「{folder}」資料夾（含其中所有內容）複製或搬移到另一個書架。',
      shelfLabel: '目標書架',
      chooseShelf: '請選擇書架',
      noShelves: '沒有其他可轉移的書架。',
      parentLabel: '目標位置',
      parentHint: '資料夾會保留原名，放在此位置：{destination}',
      rootFolder: '所有書籍（最上層）',
      loadingFolders: '載入資料夾中…',
      foldersFailed: '載入目標資料夾失敗。',
      modeLabel: '動作',
      modeCopy: '複製',
      modeCopyHint: '在目標書架產生新書，不會帶走閱讀進度。',
      readOnlySource: '這個書架是唯讀的，只能把資料夾複製出去。',
      modeMove: '搬移',
      modeMoveHint: '保留同一批書與其閱讀進度，並從目前書架移除整個資料夾。',
      confirm: '轉移',
      close: '關閉',
      progressLabel: '轉移進度',
      progressCount: '{done}／{total} 本',
      failedCount: '{failed} 本失敗',
      pending: '準備中…',
      running: '轉移中…',
      completedCopy: '資料夾已複製到目標書架。',
      completedMove: '資料夾已搬移到目標書架。',
      partial: '轉移完成，但過程中發生問題。',
      failed: '轉移失敗。',
      errors: {
        conflictFolder: '目標書架已有同名資料夾。請改選其他位置，或先為那邊的資料夾改名。',
        conflictBookId: '目標書架已經有這些書，搬移會覆蓋它們：{ids}。請改用複製，或先在那邊移除這些書。',
        failed: '無法啟動轉移。'
      }
    },
    folderErrors: {
      emptyPath: '資料夾路徑不得為空',
      createFailed: '建立資料夾失敗',
      loadFailed: '載入資料夾失敗',
      shelfNotReady: '書架仍在啟動中，尚未就緒。'
    },
    moveBookErrors: {
      notFound: '找不到書籍。',
      failed: '移動書籍失敗。'
    },
    shelf: {
      label: '書架',
      editable: '可編輯',
      readOnly: '唯讀',
      remote: '遠端',
      loading: '載入書架中...',
      empty: '尚未設定書架',
      unavailableTitle: '尚未選擇書架',
      unavailableDescription: '請先設定至少一個書架，才能瀏覽與閱讀書籍。',
      unusableDescription: '目前使用的書架缺少設定或 token，修正後才能繼續閱讀。',
      manage: '管理書架',
      fix: '修正這個書架',
      credentialRefused: '書架所在的裝置拒絕了已儲存的 token，請重新連線來更新。',
      reconnect: '重新連線'
    },
    dashboard: '首頁',
    library: '書庫',
    recentlyRead: '最近閱讀',
    series: '系列',
    trash: '垃圾桶',
    downloads: '已下載',
    adminLogs: '日誌',
    settings: '設定',
    tabNavLabel: '主導覽',
    readOnly: {
      banner: '唯讀模式已啟用。仍可瀏覽與閱讀，但寫入操作已停用。',
      shelfBanner: '這個書架是唯讀的。仍可瀏覽、閱讀與重新掃描，但寫入操作已停用。',
      writeDisabled: '伺服器目前為唯讀模式，寫入操作已停用。',
      shelfWriteDisabled: '這個書架是唯讀的，寫入操作已停用。'
    }
  },
  dashboard: {
    title: '首頁',
    loading: '載入儀表板中...',
    loadFailed: '載入儀表板資料失敗',
    shelfInitializing: '書架載入中，請稍候...',
    shelfNotReady: '書架仍在啟動中，尚未就緒。',
    empty: {
      title: '書架還是空的',
      description: '匯入第一本書就能開始使用。PlainShelf 會把書存進你的書架資料夾。',
      readOnlyDescription: '這個書架還沒有書。',
      import: '匯入書籍',
      docs: '閱讀新手指南（英文）',
      pathLabel: '書架資料夾：',
      openFolderLabel: '開啟書架資料夾'
    },
    stats: {
      totalBooks: '藏書總數',
      inProgress: '進行中',
      avgStar: '平均星等',
      totalChars: '總字數',
      ratingDistribution: '星等分佈',
      starBar: '{star} 星：{count} 本',
      currentStreak: '目前連續閱讀',
      currentStreakValue: '{days} 天'
    },
    tags: {
      title: '標籤',
      empty: '尚無標籤'
    },
    randomBook: {
      title: '隨機一本',
      empty: '尚無書籍',
      shuffle: '換一本',
      viewDetail: '查看詳情',
      readNow: '開始閱讀'
    },
    recentReading: {
      title: '最近閱讀',
      viewAll: '查看全部',
      browse: '前往書庫'
    },
    recentlyAdded: {
      title: '最近加入',
      viewAll: '查看全部'
    },
    heatmap: {
      title: '閱讀熱力圖',
      empty: '開始閱讀後，這裡會累積你的閱讀足跡。',
      legendLess: '較少',
      legendMore: '較多',
      cellLabel: '{date}：閱讀 {minutes} 分鐘'
    }
  },
  settings: {
    title: '設定',
    description: '管理應用程式選項。',
    loadFailed: '載入設定失敗',
    saveFailed: '儲存設定失敗',
    serverModeLoadFailed: '載入伺服器模式失敗',
    cover: {
      title: '封面'
    },
    importNotifications: {
      title: '通知',
      label: '匯入完成時通知',
      description:
        'PlainShelf 不在前景時，一次匯入多本書或區網匯入結束後，會用系統通知告訴你加入了幾本書或幾個書架。此偏好只保存在這台裝置。'
    },
    coverToJpg: {
      label: '將上傳封面轉為 JPG',
      description: '啟用後，封面圖片上傳時會轉換為 JPEG。'
    },
    nsfw: {
      title: '成人內容'
    },
    showNsfw: {
      label: '顯示成人內容',
      description:
        '關閉時，書架標記為成人內容的書完全不會被提供：書庫、資料夾樹、搜尋與首頁都看不到，直接輸入網址開啟也會得到「找不到」。',
      markingNote: '標記本身屬於書架，不屬於這個開關。要標記一本書，請到它的中繼資料編輯器。'
    },
    deviceNsfw: {
      title: '成人內容',
      label: '在這台裝置顯示成人內容',
      description:
        '關閉時，書架標記為成人內容的書在這台裝置上等同不存在：書庫、資料夾樹與下載清單都看不到，直接輸入網址開啟也會得到「找不到」。',
      scopeNote:
        '這個偏好只存在這台裝置，不會與 PlainShelf 伺服器同步。它適用於本 app 直接讀取雲端儲存的書架；由伺服器提供的書架，仍以伺服器自己的設定為準。'
    },
    demoStorage: {
      title: '瀏覽器儲存',
      description:
        '這個 demo 把書架存在這個瀏覽器裡。瀏覽器預設可能在空間不足時清除它；你可以請瀏覽器保留，但是否同意由瀏覽器決定。清除網站資料仍會刪掉書架，要保留請匯出。',
      statusLabel: '狀態',
      statusPersisted: '已保留：瀏覽器同意不會自行清除。',
      statusBestEffort: '未保留：瀏覽器可能在空間不足時清除。',
      statusUnsupported: '這個瀏覽器無法申請保留。',
      statusMemory: '未儲存：這個瀏覽器沒有可供 demo 使用的儲存空間，重新整理就會清空。',
      request: '申請保留',
      declined: '瀏覽器拒絕了。有些瀏覽器只對加入書籤、已安裝或常造訪的網站同意。'
    },
    readHistory: {
      title: '閱讀紀錄'
    },
    lanShare: {
      title: '分享到區網',
      label: '以唯讀分享選定的書架',
      description:
        '開啟一個唯讀匯出，同一個網路上的其他裝置可以用下方的網址和 token 把它當書架開啟，無法經由它修改任何東西。關閉時這個 App 不開任何網路連接埠。',
      addressLabel: '網路位址',
      noAddress: '找不到區網位址。請連上網路後再試一次。',
      shelvesLabel: '要分享的書架',
      noneShared: '尚未勾選任何書架，目前沒有分享任何內容。',
      urlLabel: '網址',
      tokenLabel: '存取權杖',
      revealToken: '顯示存取權杖',
      qrAlt: '含網址和 token 的 QR code',
      rotate: '更換 token',
      copy: '複製分享內容',
      copied: '已複製。傳到另一台裝置，在「新增書架」貼上。',
      pair: '配對新裝置',
      pairActive: '在另一台裝置輸入這組碼。只能用一次，{time} 後失效。',
      pairCodeLabel: '配對碼',
      pairPaired: '位於 {device} 的裝置已配對。如果不是你預期的，請按「更換 token」。',
      pairVoided: '錯誤次數過多，配對碼已作廢。請按「配對新裝置」取得新碼。',
      pairExpired: '配對碼已過期。請按「配對新裝置」取得新碼。',
      keepAwakeLabel: '分享期間讓這台 Mac 保持喚醒',
      keepAwakeDescription:
        '閒置時不讓 Mac 進入睡眠，其他裝置才能繼續讀取。螢幕仍可關閉。筆電闔上螢幕仍會睡眠，除非接著電源和外接螢幕。',
      firewall: '第一次開啟分享時，作業系統可能會詢問是否允許 PlainShelf 接受連入連線。請只在私人網路上允許。'
    },
    pageTurn: {
      title: '翻頁',
      pagedLabel: '以翻頁取代捲動',
      pagedDescription:
        '文字書一次前進一整個畫面，適合電子墨水等捲動會殘影的螢幕。點按或點擊左右兩側、左右滑動，或按 Page Up、Page Down、空白鍵與方向鍵翻頁。此偏好只保存在這台裝置。',
      label: '翻頁動畫',
      description:
        '在手機閱讀器滑動切換章節、在文字書翻頁模式翻頁，或在漫畫翻頁時，以滑入動畫顯示下一章或下一頁。系統開啟「減少動態效果」時一律不播放。此偏好只保存在這台裝置。'
    },
    readerLaunch: {
      title: '閱讀開啟方式',
      label: '按下「閱讀」時',
      description:
        '決定按下「閱讀」時如何開啟。「開新 reader」在網頁版會開新分頁，在桌面版會啟動獨立的 reader 應用程式；「在目前視窗開」則直接在目前視窗切換。此偏好只保存在這台裝置。',
      newReader: '開新 reader',
      inWindow: '在目前視窗開'
    },
    pdfOpen: {
      title: 'PDF 檔案',
      label: 'PDF 開啟方式',
      description:
        '決定對 PDF 按下「閱讀」時如何開啟。系統預設程式開啟的是書架裡的 PDF，在該程式存檔會直接改到它；唯讀書架則開啟副本。在該程式的閱讀進度不會記錄到 PlainShelf。此偏好只保存在這台裝置。',
      copyDescription:
        '決定對 PDF 按下「閱讀」時如何開啟。其他 app 開啟的是唯讀副本，在該 app 的閱讀進度與修改不會存回。此偏好只保存在這台裝置。',
      builtIn: '內建閱讀器',
      defaultApp: '系統預設程式'
    },
    epubOpen: {
      title: 'EPUB 檔案',
      label: 'EPUB 原檔開啟方式',
      description:
        '決定書籍頁面上的 EPUB 原檔按鈕如何開啟。內建檢視器不會改動檔案。系統預設程式開啟的是書架裡的 EPUB，在該程式存檔會直接改到它；唯讀書架則開啟副本。「閱讀」一律開啟轉換後的內容。此偏好只保存在這台裝置。',
      builtIn: '內建檢視器',
      defaultApp: '系統預設程式'
    },
    language: {
      title: '語言',
      label: '介面語言',
      description: '介面顯示的語言。此偏好只保存在這台裝置。'
    },
    theme: {
      title: '外觀',
      label: '主題',
      description: '介面使用淺色或深色。「跟隨系統」會依裝置設定切換。此偏好只保存在這台裝置。',
      system: '跟隨系統',
      light: '淺色',
      dark: '深色'
    },
    palette: {
      label: '配色',
      description: '介面的色調，可以搭配任何主題，不影響閱讀頁面和書架背景。此偏好只保存在這台裝置。',
      beige: '米色',
      lavender: '淡紫'
    },
    tabs: {
      general: '一般',
      reading: '閱讀',
      importCovers: '匯入與封面',
      shelves: '書架',
      system: '系統'
    },
    epubImport: {
      title: '匯入預設',
      description:
        '每次匯入都會保留原檔；PlainShelf 能閱讀的格式會另外準備閱讀用的版本。EPUB 與 FB2 可以選擇；匯入對話框可以針對單次批次覆寫，版本頁也能從保留的原檔重新轉換。',
      formats: {
        text: 'TXT 與 Markdown',
        textOutcome: '存成 UTF-8 文字，直接閱讀。',
        pdfOutcome: '保留原檔並直接閱讀。',
        cbzOutcome: '保留原檔；閱讀從中拆出的漫畫頁面。',
        file: 'Kindle、KEPUB、CBR、CB7、CBT、DJVU 與 DOCX',
        fileOutcome: '保留原檔供下載；不能在 PlainShelf 閱讀。'
      },
      presetLabel: 'EPUB 與 FB2：轉換成',
      presetHelp:
        'Markdown 以 H2 保存章節並保留支援的圖片；純文字沒有章節導覽，也不支援 Markdown 圖片。漫畫頁面適合由頁面圖片組成的 EPUB；沒有頁面圖片的 EPUB 與所有 FB2 會改轉成 Markdown。',
      presetMarkdown: 'Markdown（章節標題）',
      presetPlain: '純文字',
      presetImages: '漫畫頁面（圖片）',
      includeDescriptionLabel: '正文開頭放入簡介',
      includeDescriptionHelp: '把書籍簡介也寫在正文開頭。無論是否勾選，簡介都會存進書籍中繼資料。',
      save: '儲存',
      saving: '儲存中...'
    },
    logs: {
      title: '日誌'
    },
    logRetention: {
      label: '日誌保留期限',
      description:
        '伺服器保留幾天份的日誌檔。更舊的檔案會在日誌旋轉時刪除，也就是跨日後伺服器第一次寫入日誌的時候。填 0 表示不刪除任何檔案。',
      keepsEverything: '不會刪除任何日誌檔。',
      deletesOlderThan: '超過 {days} 天的日誌檔會被刪除。',
      invalid: '日誌保留期限必須是 0 到 3650 之間的整數天數。'
    },
    readHistoryLimit: {
      label: '閱讀紀錄數量限制',
      description:
        '這台裝置最多保留的最近閱讀書籍數量。閱讀紀錄只保存在本機，不會送到伺服器。設為 0 可停用紀錄保留。',
      invalid: '閱讀紀錄數量限制必須是非負整數。'
    },
    about: {
      title: '關於',
      description: 'PlainShelf 是本機優先的個人閱讀書庫，適合管理輕量閱讀內容，採用檔案系統優先的資料模型並提供網頁閱讀介面。',
      version: '版本',
      repository: '程式碼倉庫',
      thirdPartyFonts: '第三方字型授權',
      thirdPartySoftware: '第三方軟體授權',
      fontAttribution: 'Google Inc. · SIL Open Font License 1.1 · 套件版本 5.3.0',
      source: '來源',
      license: '完整授權條款',
      licenseTitle: '{font} 授權條款',
      licenseLoading: '正在載入授權條款…',
      licenseLoadFailed: '無法載入隨附的授權條款。',
      licenseClose: '關閉'
    },
    downloads: {
      title: '已下載書籍',
      description: '管理已下載到這台裝置、供離線閱讀的書籍。',
      open: '管理已下載書籍'
    },
    ignoredDirs: {
      title: '略過的目錄',
      description:
        '{shelf} 裡名稱符合下列項目的目錄不會成為資料夾：掃描時會略過，裡面的書也不會列出。名稱不分大小寫，出現在任何層級都算。名稱以點開頭的目錄一律略過。',
      replaces: '這份清單會取代內建預設，而不是加在預設之上。仍想略過的預設項目請保留在清單裡。',
      sourceDefault: '這個書架使用內建預設。',
      sourceShelfConfig: '這個書架使用自己的清單，存在書架的 shelf.json 裡。',
      missingDefaults:
        '這份清單少了 {names}，這些是 PlainShelf 預設會略過的目錄。這些名稱的目錄將被列為資料夾，裡面的書也會出現在書庫中。',
      empty: '除了隱藏目錄之外，不略過任何目錄。',
      name: '目錄名稱',
      reason: '原因',
      reasonPlaceholder: '選填',
      add: '新增目錄',
      remove: '移除',
      discard: '放棄變更',
      reset: '改用預設',
      resetHelp: '改用預設會移除這個書架自己的清單，之後書架會跟著內建預設走，包括日後版本新增的項目。',
      save: '儲存',
      saving: '儲存中...',
      saved: '已儲存，書庫現在使用這份清單。',
      nameRequired: '每一列都需要填目錄名稱。',
      readOnly: '這個書架是唯讀的，無法在這裡修改清單。',
      loading: '載入中...',
      loadFailed: '無法載入略過的目錄。',
      saveFailed: '無法儲存略過的目錄。',
      conflict: '書架的 shelf.json 在載入後被修改過。請重新載入以查看目前的清單。',
      reload: '重新載入'
    },
    skippedDirs: {
      title: '上次掃描略過的目錄',
      description:
        '書庫裡找不到的書，可能放在被略過的目錄裡。檢查後會列出上次掃描略過的目錄，並計算每個目錄裡有幾本書。在網路共用資料夾上，這會讀遍每個被略過的目錄，可能需要一點時間。',
      check: '檢查略過的目錄',
      checking: '檢查中...',
      unavailable: '這個書架是從匯出的書籍快取列出，而不是掃描出來的，所以沒有可回報的內容。更新書目清單即可掃描。',
      none: '上次掃描沒有略過任何目錄。',
      holdBooks: '有 {count} 個被略過的目錄裡有書，這些書不會出現在書庫中。',
      books: '{count} 本書',
      noBooks: '被略過的目錄裡都沒有書。',
      noBooksHere: '沒有書',
      unreadable: '無法讀取',
      showRest: '顯示 {count} 個沒有書的略過目錄',
      ruleHidden: '名稱以點開頭',
      ruleDefault: '內建預設',
      ruleShelfConfig: '這個書架的清單',
      failed: '無法檢查略過的目錄。'
    },
    bookCache: {
      title: '行動裝置書籍快取',
      description:
        '每個書架都會在自己的 app 資料夾裡保存一份書目清單，讓透過雲端儲存讀取同一個書架的手機不必自行掃描。這份清單會自動更新；若希望手機立刻看到剛才的變更，可以在這裡手動更新。',
      export: '立即更新',
      exporting: '更新中...',
      success: '書籍快取已更新。',
      failed: '更新書籍快取失敗。'
    },
    serverAccess: {
      title: '網路連線',
      loadFailed: '無法讀取伺服器的連線設定。',
      confPath: '設定檔',
      confPathUnknown: '未提供',
      listenAddr: '監聽位址',
      reach: '可連線的裝置',
      reachLoopback: '只有這台電腦',
      reachLAN: '區網內的其他裝置',
      securityMode: '安全模式',
      protectRead: '閱讀也需要 token（protect_read）',
      on: '開啟',
      off: '關閉',
      allowedOrigins: '允許的來源（allowed_origins）',
      openTitle: '要讓區網內的其他裝置連線',
      openSteps:
        '在設定檔改這三項：用 server_conf.addr 監聽所有網路介面、保留 app_conf.security.mode，並把其他裝置要開啟的位址加進 app_conf.security.allowed_origins。',
      openNoLAN: '伺服器沒有找到區網位址，請把 <LAN-IP> 換成這台電腦在區網中的位址。',
      openRestart: '存檔後重新啟動伺服器；監聽位址只在啟動時讀取。'
    },
    shelves: {
      title: '書架',
      loadFailed: '載入書架失敗',
      empty: '尚未設定書架。',
      serverManaged: '書架由伺服器設定管理。要新增書架，請修改伺服器的設定檔，再重新啟動伺服器。',
      serverManagedLink: '如何新增書架',
      name: '名稱',
      idColumn: 'ID',
      remove: '刪除',
      removing: '移除中...',
      removeFailed: '移除書架失敗',
      removeShelfTitle: '刪除書架',
      removeConfirmDescription: '此操作只會從 PlainShelf 中移除書架，不會刪除目錄。',
      removeRemoteConfirmDescription: '此操作只會從 PlainShelf 中移除書架，另一台裝置上的書不受影響。從這個書架下載到這台裝置的書會一併刪除。',
      addShelf: '新增書架',
      addShelfTitle: '新增書架',
      addShelfCloseLabel: '關閉建立書架對話框',
      addShelfNameLabel: '書架名稱',
      addShelfNamePlaceholder: '小說',
      addShelfDirectoryLabel: '資料夾路徑',
      addShelfDirectoryPlaceholder: '/home/you/Books',
      addShelfBrowse: '瀏覽…',
      addShelfSubmit: '加入書架',
      addShelfAdding: '建立中...',
      addShelfFailed: '建立書架失敗',
      addShelfIDPreview: '書架 ID：',
      addShelfLocationLabel: '書架位置',
      addShelfLocationNew: '新資料夾',
      addShelfLocationNewHelp: '在 PlainShelf 的書架目錄建立',
      addShelfLocationExisting: '現有資料夾',
      addShelfLocationExistingHelp: '指向你自己的資料夾，原樣開啟',
      addShelfLocationBrowser: '存在這個瀏覽器',
      addShelfLocationBrowserHelp: '放在瀏覽器的儲存空間，瀏覽器可能會清掉',
      addShelfLocationFolder: '這台電腦上的資料夾',
      addShelfLocationFolderHelp: '空資料夾或既有的書架，最多 512 MiB',
      addShelfFolderLabel: '資料夾',
      addShelfFolderPlaceholder: '尚未選擇資料夾',
      folderNeedsPermission: '瀏覽器需要你再次允許，才能開啟這個資料夾。',
      qrConfirm: '匯入書架',
      qrDone: '完成',
      qrTitle: '貼上 QR 內容一次加入',
      qrPaste: 'QR JSON 內容',
      qrPreview: '預覽書架',
      qrHelp: '先預覽，再確認新增所有列出的唯讀 PlainShelf 來源。失敗項目不儲存；清單上已有的書架會保留名稱，只換成新 token。',
      qrAdded: '已新增',
      qrExists: '已存在，token 沒有變',
      qrFailed: '無法匯入此書架',
      addShelfDefaultPath: '將建立的資料夾：',
      addShelfDirectoryNotAbsolute: '請輸入從磁碟根目錄開始的完整路徑。',
      removeConfirmYes: '刪除書架',
      addShelfFolderNotFound: '找不到這個資料夾。請檢查路徑，或先接上它所在的磁碟。',
      addShelfFolderListed: '這個資料夾已經是書架「{name}」。請選擇其他資料夾。',
      addShelfFolderLocked:
        '這個資料夾正由另一個 PlainShelf 開著，可能在這台或別台電腦上。請先在那邊關閉後再試一次，或以唯讀方式新增。',
      localOpenFailed: '無法開啟此書架。',
      localOpenFailedReason: '無法開啟此書架：{reason}',
      virtualOpenFailed: '無法開啟此虛擬書架。請確認連線並解鎖鑰匙圈後重試。',
      openFolder: '開啟資料夾',
      openFolderFailed: '無法開啟書架資料夾',
      modify: '修改',
      modifyShelfTitle: '修改書架',
      modifyShelfCloseLabel: '關閉修改書架對話框',
      modifyShelfSubmit: '儲存',
      modifyShelfSaving: '儲存中...',
      modifyShelfFailed: '修改書架失敗',
      shelfBusy: '這個書架仍在使用中，例如背景工作尚未結束。沒有任何變更，請稍後再試。',
      modifyShelfIDLabel: 'ID',
      modifyShelfPathLabel: '路徑',
      modifyShelfNameLabel: '書架名稱',
      modifyShelfNamePlaceholder: '小說',
      readOnlyLabel: '唯讀書架',
      readOnlyHelp:
        '開啟書架但完全不寫入 —— 還原的備份、唯讀掛載點、封存快照。書可以瀏覽與閱讀，但不能新增、修改或刪除。',
      readOnlyEffectLock: '停用檔案鎖定，因為取得鎖本身就是一次寫入。',
      readOnlyEffectBookCache: '不會為這個書架輸出書籍快取檔。',
      readOnlyEffectPath: '不會建立目錄：路徑必須已經存在，否則書架無法開啟。',
      scanIntervalLabel: '掃描間隔',
      scanIntervalModeDefault: '使用預設值（每 1 分鐘）',
      scanIntervalModeEvery: '最多每…掃描一次',
      scanIntervalModeAlways: '每次重新整理都完整掃描',
      scanIntervalAmountLabel: '掃描間隔數值',
      scanIntervalUnitLabel: '掃描間隔單位',
      scanIntervalUnitSeconds: '秒',
      scanIntervalUnitMinutes: '分鐘',
      scanIntervalUnitHours: '小時',
      scanIntervalHelpDefault:
        '最多每 1 分鐘完整掃描一次書架；在 PlainShelf 之外新增的書最晚在下次掃描時出現。',
      scanIntervalHelpEvery:
        '間隔越長越省磁碟與網路 I/O，但在 PlainShelf 之外新增的書也要等更久才會出現。',
      scanIntervalHelpAlways:
        '每次重新整理都走一遍整個書架。本機磁碟沒問題，網路書架會很吃資源。',
      scanIntervalAdjusted:
        '已存的間隔 {value} 無法用這組控制項精確表示，已改為上面的值。',
      advancedSettings: '進階設定',
      bookCheckIntervalLabel: '單本過期檢查間隔',
      bookCheckIntervalAmountLabel: '單本過期檢查間隔數值',
      bookCheckIntervalHelpDefault:
        '跟隨掃描間隔。在網路書架上，列表操作的 I/O 主要來自這裡；若列表變慢，可把它設得比掃描間隔更長。',
      bookCheckIntervalHelpEvery:
        '兩次檢查之間，列表直接由記憶體提供、不碰檔案系統。間隔越長，網路往返越少，但在 PlainShelf 之外改動的書也要等更久才會反映。',
      bookCheckIntervalHelpAlways:
        '每次列表都重新檢查每一本書。本機磁碟沒問題，網路書架會很吃資源。'
    }
  },
  adminLogs: {
    title: '日誌',
    refresh: '重新整理',
    description: '選擇日誌名稱與日期以查看日誌檔內容。',
    name: '名稱',
    date: '日期',
    source: '來源',
    filename: '檔名',
    size: '大小',
    empty: '目前沒有可瀏覽的日誌檔。',
    emptyHint:
      '只有將 log_file.type 設為 filename_rotate 或 filename 的 logger 才會出現在這裡；寫到 stderr 或 stdout（預設）的 logger 不會。若要瀏覽日誌，請設定檔案型別；若已經設定，請待它寫入第一個檔案後再重新載入。',
    emptyContent: '所選日誌檔沒有內容。',
    missingForDate: '{date} 沒有可用的日誌檔。',
    loadingList: '載入日誌檔中...',
    loadingContent: '載入日誌內容中...',
    loadFailed: '載入日誌檔失敗',
    loadContentFailed: '載入日誌內容失敗',
    truncated: '僅顯示這個 {total} 檔案的最後 {shown}。',
    loadMore: '載入更多'
  },
  maintenance: {
    duplicateContent: '重複內容',
    duplicates: {
      description: '用來檢視內容完全相同的書籍，以及幾乎每一頁都相同的漫畫。',
      scanning: '掃描重複內容群組中...',
      empty: '沒有發現重複內容。',
      emptyHint: '你的書庫很乾淨。',
      loadFailed: '載入重複內容失敗',
      groupTitle: '重複群組 #{index}',
      groupSummary: '{count} 本書的內容完全相同',
      overlapTitle: '可能重複 #{index}',
      overlapSummary: '有 {shared} 頁相同；「{a}」多 {extraA} 頁，「{b}」多 {extraB} 頁',
      comicHash: {
        missingNote: '{total} 本漫畫中有 {missing} 本還沒有頁面雜湊，暫不比對',
        allHashed: '{total} 本漫畫都已有頁面雜湊',
        build: '計算漫畫頁面雜湊',
        building: '計算中… {percent}%',
        failed: '無法計算漫畫頁面雜湊。',
        readOnly: '唯讀書架無法計算漫畫頁面雜湊。'
      },
      open: '開啟',
      delete: '刪除',
      deleting: '刪除中...',
      deleteLabel: '刪除「{title}」',
      untitledBook: '這本書',
      deleteFailed: '刪除書籍失敗'
    },
    similarContent: '相似內容',
    similar: {
      description: '內容相似但非完全相同的書：不同版本、被刪節過的版本，或同一段錄音的兩份稿。',
      scanning: '比對書籍中…',
      empty: '此檔位下沒有相似的書。',
      emptyHint: '放寬檔位，或關掉「只顯示節本」，就能擴大範圍。',
      loadFailed: '比對書籍失敗',
      estimate: {
        title: '這次比對超出自動執行的預算。',
        counts: '共 {total} 本書，其中 {fingerprinted} 本已有指紋，會進行 {pairs} 組比對。',
        work: '約需 {work} 個合併步驟（大約 {seconds} 秒）。',
        confirm: '仍要比對'
      },
      resultCount: '{count} 組',
      tiersLabel: '相似程度',
      tiers: {
        nearIdentical: '幾乎一模一樣',
        sameBook: '同書不同版',
        sameSource: '疑似同源'
      },
      advanced: '進階',
      thresholdLabel: '最低相似度',
      diffReadout: '每 100 字約 {count} 字不同',
      subsetToggle: '只顯示節本（其中一本被刪過）',
      relations: {
        identical_after_normalize: '正規化後相同',
        subset: '節本',
        near_identical: '幾乎一模一樣',
        same_source: '同源'
      },
      pairSimilarity: '相似度 {percent}%',
      fingerprint: {
        missingNote: '{total} 本書中有 {missing} 本尚未建立指紋',
        allBuilt: '{total} 本書都已建立指紋',
        build: '建立指紋',
        building: '建立中… {percent}%',
        forceRebuild: '強制重建',
        forceRebuilding: '重建中… {percent}%',
        forceConfirmTitle: '重建所有指紋?',
        forceConfirmBody:
          '這會忽略快取,把每一份內容的指紋從頭重算一次,在大型書架上可能需要一些時間。既有指紋不會遺失,只是全部重建。除非相似結果看起來有誤,否則不需要這麼做。',
        forceConfirmAction: '全部重建',
        busy: '已有指紋 sweep 正在進行,請等它完成再試。',
        failed: '無法建立指紋。',
        readOnly: '唯讀書架無法建立指紋。'
      },
      card: {
        moreComplete: '較完整',
        charsLabel: '字數',
        formatLabel: '格式',
        sourcesLabel: '內容份數',
        folderLabel: '檔位',
        addedLabel: '加入',
        fewerChars: '少 {count} 字',
        relationDesc: {
          identical_after_normalize: '內容逐字相同，只差在換行與標點。',
          near_identical: '每 100 字約 {count} 字不同。',
          subset: '下面這本的內容幾乎全部包含在上面那本裡，少約 {percent}%。',
          same_source: '每 100 字約 {count} 字不同，可能是同一來源的不同轉錄。'
        },
        deleteKeepNote: '另一本「{otherTitle}」會保留在書架上。',
        deleteCompare: '這一本有 {thisChars} 字，另一本有 {otherChars} 字。',
        deleteMoreCompleteWarning: '這是比較完整的一本 —— 刪掉它會失去另一本沒有的內容。'
      }
    }
  },
  library: {
    allBooks: '所有書籍',
    spineTiers: {
      collapseAll: '全部收合',
      expandAll: '全部展開',
      seeAll: '查看全部',
      openFolder: '查看「{folder}」的所有書籍',
      more: '還有 {count} 本'
    },
    searchPlaceholder: '搜尋書籍...',
    clearSearch: '清除搜尋',
    sort: '排序',
    sortBy: {
      updated: '更新時間',
      created: '建立時間',
      title: '標題'
    },
    order: {
      asc: '升冪',
      desc: '降冪'
    },
    charCount: {
      label: '字數',
      minLabel: '字數下限',
      maxLabel: '字數上限',
      minPlaceholder: '下限',
      maxPlaceholder: '上限',
      clear: '清除字數範圍',
      unknownNote: '其中 {count} 本字數未知',
      refreshStats: {
        action: '更新 {count} 本的內容統計',
        busy: '更新中… {percent}%',
        done: '已更新 {count} 本',
        partial: '已更新 {succeeded} 本，{failed} 本失敗',
        failed: '無法更新內容統計。'
      }
    },
    import: '匯入 ▾',
    importFromFiles: '從檔案匯入',
    newEmptyBook: '建立空白書籍',
    backdrop: {
      button: '書架背景',
      title: '書架背景',
      hint: '每個書架各自設定，只存在這台裝置，不會寫入書架。',
      fill: '背景',
      none: '無',
      placement: '顯示在',
      scene: {
        'twilight-study': '暮光書房'
      },
      placements: {
        sidebar: '側欄',
        content: '頁面內容',
        both: '兩者'
      },
      strength: '內容區濃度',
      swatch: {
        sage: '鼠尾草綠',
        sky: '天空藍',
        lavender: '薰衣草紫',
        rose: '玫瑰粉',
        sand: '沙色',
        slate: '石板灰'
      },
      chooseImage: '選擇圖片…',
      replaceImage: '更換圖片…',
      reset: '恢復預設',
      limit: '圖片上限 {max} MB。',
      done: '完成',
      close: '關閉書架背景',
      notImage: '這個檔案不是圖片。',
      tooLarge: '圖片超過 {max} MB，請選擇較小的圖片。',
      quotaExceeded: '這台裝置沒有空間儲存這張圖片。請選擇較小的圖片，或清除其他書架的背景。',
      saveFailed: '無法在這台裝置上儲存背景。'
    },
    offline: {
      downloadedOnly: '目前連不到這個書架，只列出已下載的書。',
      sourceUnreachable: '目前連不到這個書架。書單是上次更新的內容，只有已下載的書能打開。',
      retrying: '重試中…'
    },
    empty: {
      noDownloadedBooks: '沒有已下載的書籍。',
      noBooksFound: '找不到「{query}」相關書籍{folderSuffix}。',
      noBooksInFolder: '{folder} 目前沒有書籍。',
      noBooksYet: '目前尚無書籍。',
      noBooksInCharCountRange: '沒有落在此字數範圍的書籍。',
      noBooksMatchFilters: '沒有符合目前篩選條件的書籍。',
      clearFiltersHint: '換個關鍵字搜尋，或清除搜尋與篩選條件以顯示這裡的所有書籍。',
      clearFilters: '清除篩選',
      noBooksForCondition: '沒有符合{condition}的書籍。'
    },
    filters: {
      button: '篩選',
      buttonActive: '篩選，{count} 個條件',
      title: '篩選條件',
      close: '關閉篩選',
      clearAll: '清除全部',
      chipsLabel: '已套用的條件',
      removeChip: '移除{filter}',
      facetSearchPlaceholder: '搜尋…',
      facetSearchLabel: '搜尋{field}',
      facetEmpty: '沒有可選值',
      value: {
        any: '全部',
        has: '有',
        unset: '未設定'
      },
      chip: {
        pair: '{field}：{value}',
        separator: '、'
      },
      fields: {
        author: {
          label: '作者',
          emptyNote: '沒有作者、或作者只有空字串的書籍算作未設定。'
        },
        tags: {
          label: '標籤',
          emptyNote: '沒有標籤、或標籤只有空字串的書籍算作未標記。'
        },
        series: {
          label: '系列',
          emptyNote: '沒有系列名稱的書籍算作未設定。'
        },
        language: {
          label: '語言',
          emptyNote: '沒有設定語言的書籍算作未設定。'
        },
        cover: {
          label: '封面',
          emptyNote: '只有實際存有封面圖檔的書籍才算有封面。'
        },
        charCount: {
          label: '字數',
          emptyNote: '尚未計算字數的書籍會在下方顯示為未知。'
        }
      }
    },
    titleSearch: '搜尋',
    titleFolder: '資料夾',
    moreActions: '更多書庫操作',
    refreshShelf: '更新書單',
    refreshingShelf: '更新中…',
    lastSynced: '上次更新 {time}',
    neverSynced: '尚未更新',
    scanFound: '找到 {books}、{folders}',
    scanBooks: '{count} 本書',
    scanFolders: '{count} 個資料夾',
    scanInProgress: '這個書架正在掃描中，請等這次掃描結束後再試。',
    scanRateLimited: '更新得太頻繁了，請在 {seconds} 秒後再試。',
    loadFailed: '載入書籍失敗',
    refreshFailed: '更新書單失敗',
    requestTimeout: '請求逾時——書架可能較慢或無法連線。',
    shelfNotReady: '書架仍在啟動中，尚未就緒。'
  },
  fileDownload: {
    download: '下載',
    export: '匯出檔案',
    busy: '準備中...',
    current: '目前版本：{name}',
    currentUnlisted: '目前版本',
    original: '原檔：{name}',
    wholeBook: '整本書（所有檔案）'
  },
  externalOpen: {
    openEpub: '開啟 EPUB 原檔',
    opening: '正在用系統預設程式開啟。在該程式的閱讀進度不會記錄到 PlainShelf。',
    openedCopy: '已開啟唯讀副本，在該程式的閱讀進度與修改不會存回。',
    epubNote:
      '「開啟 EPUB 原檔」開的是書架裡的檔案，在其他程式存檔會直接改到它；要重新轉換原檔，「閱讀」才會顯示新內容。在該程式的閱讀進度不會記錄。',
    pdfNote: '「閱讀」會用系統預設程式開啟書架裡的 PDF，在該程式存檔會直接改到它。在該程式的閱讀進度不會記錄。',
    copyNote: '其他程式開啟的是這本書的唯讀副本，在該程式的閱讀進度與修改不會存回。',
    noApp: '這台裝置沒有可開啟此檔案的程式。請先安裝，或改用下載。',
    launchFailed: '無法啟動系統預設程式，可以改用下載。',
    needsConnection: '這台裝置上沒有原檔。請連線到書架後再試一次。',
    openFailed: '無法開啟檔案：{reason}',
    download: '改用下載'
  },
  bookDetail: {
    documentTitle: '書籍',
    loading: '載入書籍詳情中...',
    root: '所有書籍',
    folderPath: '書籍所在資料夾',
    ratingLabel: '評分 {rating} 顆星',
    seriesValue: '{name} 第 {index} 集',
    emptyDetails: '這本書目前沒有其他詳細資料。',
    sections: {
      info: '書籍資訊',
      notes: '備註',
      chapters: '章節'
    },
    chapters: {
      showAll: '顯示全部 {count} 章',
      showLess: '收合章節'
    },
    fields: {
      format: '格式',
      language: '語言',
      publishedAt: '出版日期',
      series: '系列',
      tags: '標籤',
      lines: '行數',
      characters: '字數',
      pages: '頁數',
      size: '大小',
      comment: '書籍備註',
      importNotes: '匯入備註'
    },
    importNote: {
      remove: '刪除',
      removeLabel: '刪除匯入備註',
      removeFailed: '無法刪除匯入備註。',
      confirm: {
        title: '刪除匯入備註？',
        message: '這則備註記錄了這份文字是怎麼匯入或轉換來的。刪除後無法復原，但不會動到文字本身。',
        confirm: '刪除備註'
      }
    },
    progress: {
      sectionLabel: '閱讀進度與操作',
      eyebrow: '閱讀進度',
      label: '已閱讀 {percent}%',
      deviceOnly: '閱讀進度只存在這台裝置；其他裝置和瀏覽器各自記錄。',
      start: '尚未開始',
      continue: '繼續上次的進度',
      reread: '已讀完'
    },
    fileOnly: {
      sectionLabel: '檔案操作',
      title: '這種格式無法在 PlainShelf 閱讀',
      hint: '這裡保存的是原始檔案，請存下後用其他程式開啟。'
    },
    actions: {
      startReading: '開始閱讀',
      continueReading: '繼續閱讀 · {percent}%',
      reread: '重新閱讀',
      more: '更多',
      edit: '編輯',
      viewEpub: '檢視 EPUB 原檔',
      editSources: '編輯內文',
      updateStats: '更新內容統計',
      updatingStats: '更新統計中...',
      openFolder: '開啟資料夾',
      copyTo: '複製到…',
      moveTo: '移動到…',
      transferTo: '轉移到其他書架…',
      moveToTrash: '移到垃圾桶',
      movingToTrash: '移動中...',
      dismiss: '關閉'
    },
    messages: {
      imported: '書籍匯入成功。',
      saved: '書籍資訊已儲存。',
      copied: '書籍已複製。',
      exported: '已匯出至 {location}',
      downloadRequired: '請先將這本書下載到裝置，才能開始閱讀。',
      downloadFinished: '這本書已下載到裝置，可以開始閱讀了。',
      readerLaunchFailed: '獨立 reader 沒有開啟，已改在目前視窗開啟這本書。請確認已安裝 PlainShelf Reader。'
    },
    errors: {
      restartReading: '無法重新開始閱讀。',
      updateStats: '更新內容統計失敗',
      loadFailed: '載入詳情失敗',
      deleteFailed: '刪除書籍失敗',
      downloadFailed: '下載書籍失敗',
      exportNeedsServer: '需要連上伺服器才能匯出這個檔案。',
      downloadInterrupted: '下載在完成前中斷。如果書正在被修改，請再試一次。',
      openFolderFailed: '開啟書籍資料夾失敗',
      moveFailed: '移動書籍失敗',
      copyFailed: '複製書籍失敗',
      transferFailed: '無法開始轉移',
      transferPollFailed: '無法追蹤轉移進度。'
    },
    move: {
      title: '移動書籍'
    },
    copy: {
      title: '複製書籍',
      confirm: '複製',
      copying: '複製中...'
    },
    transfer: {
      title: '轉移到其他書架',
      description: '將「{title}」複製或搬移到另一個書架。',
      shelfLabel: '目標書架',
      chooseShelf: '請選擇書架',
      noShelves: '沒有其他可轉移的書架。',
      folderLabel: '目標資料夾',
      rootFolder: '所有書籍（最上層）',
      loadingFolders: '載入資料夾中…',
      foldersFailed: '載入目標資料夾失敗。',
      modeLabel: '動作',
      modeCopy: '複製',
      modeCopyHint: '在目標書架產生一本新書，不會帶走閱讀進度。',
      readOnlySource: '這個書架是唯讀的，只能把書複製出去。',
      modeMove: '搬移',
      modeMoveHint: '保留同一本書與其閱讀進度，並從目前書架移除。',
      confirm: '轉移',
      close: '關閉',
      progressLabel: '轉移進度',
      pending: '準備中…',
      running: '轉移中…',
      completedCopy: '書籍已複製到目標書架。',
      completedMove: '書籍已搬移到目標書架。',
      partial: '轉移完成，但過程中發生問題。',
      failed: '轉移失敗。'
    },
    cover: {
      options: '封面選項',
      upload: '上傳',
      remove: '移除',
      generate: '產生封面',
      uploading: '正在上傳封面...',
      removing: '正在移除封面...',
      updated: '封面已更新。',
      removed: '封面已移除。',
      dropHint: '放開圖片即可更新封面',
      unsupported: '僅支援 JPG、JPEG、PNG、WebP 與 GIF。',
      uploadFailed: '封面上傳失敗',
      uploadFailedWithReason: '封面上傳失敗：{reason}',
      removeFailed: '封面移除失敗',
      removeFailedWithReason: '封面移除失敗：{reason}',
      confirmTitle: '更新書籍封面？',
      confirmQuestion: '要使用這張圖片更新書籍封面嗎？',
      confirm: '更新封面',
      fromPage: {
        open: '從頁面選擇',
        first: '使用第一頁',
        title: '選擇一頁作為封面',
        missing: '遺失'
      },
      generator: {
        title: '產生封面',
        close: '關閉產生封面對話框',
        bookTitle: '書名',
        author: '作者',
        noAuthor: '（沒有作者）',
        background: '背景風格',
        layout: '版面',
        cancel: '取消',
        save: '儲存',
        saving: '儲存中...',
        noTitle: '（沒有書名）',
        canvasUnavailable: '無法產生封面：不支援畫布。',
        exportFailed: '無法匯出封面圖片。',
        saveFailed: '封面儲存失敗。',
        backgrounds: {
          plainLight: '簡潔亮色',
          plainDark: '簡潔深色',
          warmPaper: '溫暖紙張',
          softGradient: '柔和漸層',
          minimalSolid: '極簡純色'
        },
        layouts: {
          centered: '書名置中，作者置於下方',
          topBottom: '書名靠上，作者靠下',
          largeTitle: '大型置中書名',
          minimal: '極簡版面'
        }
      }
    }
  },
  bookCollection: {
    noFolder: '未分類',
    noDate: '無日期',
    volume: '第 {index} 集',
    loadingBooks: '載入書籍中...',
    shelfInitializing: '書架載入中，請稍候...',
    shelfUnreachable: '書架回應逾時，可能無法連線（例如 SMB 掛載已中斷）。',
    booksCount: '{count} 本書',
    viewMode: {
      list: '列表',
      card: '卡片',
      title: '標題',
      spine: '書脊'
    },
    nsfwBadge: {
      label: '成人內容',
      title: '已標記為成人內容'
    },
    downloadState: {
      notDownloaded: '未下載',
      downloaded: '已下載',
      updateAvailable: '有更新',
      downloading: '下載中…',
      failed: '下載失敗'
    },
    contextMenu: {
      read: '閱讀',
      openDetail: '開啟詳情',
      openBookFolder: '開啟書籍資料夾',
      download: '下載',
      edit: '編輯',
      delete: '刪除'
    },
    selection: {
      toolbarLabel: '已選書籍操作',
      mobileToolbarLabel: '已選書籍下載列',
      selectedCount: '已選 {count} 本',
      selectBook: '選取「{title}」',
      selectAll: '選取本頁',
      move: '移動',
      trash: '移到垃圾桶',
      download: '下載到裝置',
      downloading: '下載中…',
      moveTitle: '移動已選書籍',
      moveTarget: '目的地',
      rootFolder: '所有書籍（最上層）',
      chooseFolder: '選擇目的地',
      newFolder: '新資料夾…',
      newFolderName: '在「{parent}」建立新資料夾',
      newFolderCancel: '取消新資料夾',
      confirmMove: '移動 {count} 本',
      confirmMoveOne: '移動 1 本',
      moving: '移動中…',
      seriesAction: '設定系列',
      seriesTitle: '設定已選書籍的系列',
      seriesName: '系列名稱',
      seriesNamePlaceholder: '例如：魔戒',
      seriesStartIndex: '起始集數',
      seriesHelp: '依書名順序編號，每本加 1。',
      seriesClear: '移除這些書的系列',
      seriesNameRequired: '請輸入系列名稱。',
      seriesStartInvalid: '起始集數必須是 0 以上。',
      confirmSeries: '套用到 {count} 本',
      confirmSeriesOne: '套用到 1 本',
      trashTitle: '將已選書籍移到垃圾桶',
      trashQuestion: '確定將已選的 {count} 本書移到垃圾桶嗎？',
      trashDescription: '之後仍可從垃圾桶還原這些書籍。',
      confirmTrash: '移到垃圾桶',
      processing: '處理書籍中…',
      progressLabel: '批次操作進度',
      complete: '已完成 {count} 本書。',
      partial: '成功 {succeeded} 本；失敗 {failed} 本。',
      failed: '批次操作失敗。',
      close: '關閉',
      startFailed: '無法啟動批次操作',
      pollFailed: '無法繼續取得批次操作進度。',
      downloadComplete: '已下載 {count} 本書。',
      downloadPartial: '成功下載 {succeeded} 本；失敗 {failed} 本。',
      failureCodes: {
        not_found: '找不到書籍',
        unsupported_schema: '書籍由較新的 PlainShelf 版本建立',
        move_failed: '無法移動書籍',
        trash_failed: '無法將書籍移到垃圾桶',
        set_series_failed: '無法更新書籍的系列',
        download_failed: '無法下載書籍'
      }
    }
  },
  pagination: {
    perPage: '每頁',
    booksSuffix: ' 本',
    firstPage: '第一頁',
    lastPage: '最後一頁'
  },
  deleteModal: {
    closeLabel: '關閉刪除確認視窗',
    title: '確認刪除',
    description: '刪除後無法復原。',
    confirm: '刪除',
    cancel: '取消',
    busy: '刪除中...',
    question: '確定刪除「{itemName}」？',
    trash: {
      title: '移到垃圾桶？',
      description: '之後可以從垃圾桶還原。',
      confirm: '移到垃圾桶',
      busy: '移到垃圾桶中...',
      question: '確定將「{itemName}」移到垃圾桶？'
    }
  },
  series: {
    title: '系列',
    count: '{count} 個系列',
    bookCountOne: '1 本',
    bookCountMany: '{count} 本',
    emptyTitle: '還沒有系列',
    emptyDescription: '從書庫打開一本書，在書籍資訊裡填上系列名稱與集數，書就會歸到這裡。',
    goToLibrary: '前往書庫',
    detailEmpty: '這個書架上沒有屬於這個系列的書。',
    backToAll: '所有系列',
    reorder: {
      edit: '編輯順序',
      title: '編輯系列順序',
      hint: '拖曳書籍或按 Alt+上/下調整。儲存後會依此順序重新編排整個系列的集數。',
      save: '儲存順序',
      moveUp: '將 {title} 上移',
      moveDown: '將 {title} 下移',
      tooLarge: '超過 {max} 本的系列無法在這裡調整順序。'
    }
  },
  readHistory: {
    title: '最近閱讀',
    empty: '目前沒有閱讀紀錄。開啟一本書後會顯示在這裡。',
    clear: '清除紀錄',
    clearing: '清除中...',
    loadFailed: '載入閱讀紀錄失敗',
    clearFailed: '清除閱讀紀錄失敗'
  },
  trash: {
    title: '垃圾桶',
    loading: '載入已刪除書籍中...',
    empty: '垃圾桶目前是空的',
    emptyDescription: '移到垃圾桶的書會留在這裡，直到你還原或永久刪除。',
    loadFailed: '載入垃圾桶失敗',
    restoreFailed: '還原書籍失敗',
    permanentDeleteFailed: '永久刪除書籍失敗',
    restored: '已將「{title}」還原到「{folder}」。',
    restoredToTop: '已將「{title}」還原到最上層。',
    restoredElsewhere: '已還原「{title}」。',
    columns: {
      title: '標題',
      authors: '作者',
      originalFolder: '原始資料夾',
      originalPath: '原始路徑',
      deletedAt: '刪除時間',
      actions: '操作'
    },
    actions: {
      restore: '還原',
      permanentDelete: '永久刪除'
    },
    permanentDelete: {
      title: '永久刪除',
      description: '此操作會永久刪除資料，且無法復原。',
      confirm: '永久刪除',
      busy: '永久刪除中...'
    },
    emptyAll: {
      action: '清空垃圾桶',
      title: '清空垃圾桶',
      question: '確定要永久刪除垃圾桶中的 {count} 本書嗎？',
      questionUnknownCount: '確定要永久刪除垃圾桶中的所有內容嗎？部分書籍不會列在上方，但同樣會被移除。',
      description: '此操作會永久刪除資料，且無法復原。',
      confirm: '清空垃圾桶',
      busy: '清空中...',
      close: '關閉',
      progressLabel: '清空垃圾桶進度',
      pending: '等待開始...',
      running: '刪除書籍中...',
      completed: '垃圾桶已清空。',
      partiallyCompleted: '有部分書籍未能刪除，詳情請查看日誌。',
      failed: '無法開始刪除，垃圾桶可能無法讀取或被鎖定。',
      startFailed: '啟動清空垃圾桶失敗',
      pollFailed: '無法取得進度，請重新整理頁面查看目前狀態。'
    }
  },
  downloads: {
    title: '已下載書籍',
    description: '已下載到這台裝置、供離線閱讀的書籍。',
    overview: {
      countLabel: '已下載書籍數',
      count: '已下載 {count} 本',
      totalSizeLabel: '總佔用空間',
      deviceStorageLabel: '裝置儲存空間',
      storageFree: '剩餘 {free}'
    },
    list: {
      loading: '載入已下載書籍中...',
      loadFailed: '載入已下載書籍失敗',
      empty: '尚未下載任何書籍。'
    },
    item: {
      remove: '移除下載'
    },
    detail: {
      download: '下載到裝置',
      downloading: '下載中...',
      remove: '移除下載',
      retry: '重試下載',
      downloadFailed: '下載書籍失敗',
      sourceUnavailable: '連不上書架來源，請確認提供書架的電腦或 NAS 已開啟。',
      notDownloaded: '這本書還沒下載到這台裝置，現在也連不上書架。請檢查網路，並確認提供書架的電腦或 NAS 已開啟，再試一次。',
      sourceUnauthorized: '書架來源拒絕了這組憑證，請到設定更新 token 或密碼。'
    },
    removeConfirm: {
      title: '移除下載',
      description: '此操作會移除這台裝置上的離線副本，之後仍可隨時重新下載。',
      confirm: '移除下載',
      busy: '移除中...',
      failed: '移除下載失敗'
    }
  },
  readerApp: {
    noBook: '目前沒有開啟任何書籍。',
    openBook: '開啟書籍…',
    openFailed: '無法以書籍格式開啟這個資料夾。'
  },
  reader: {
    pdf: {
      unreadable: '無法開啟這份 PDF，檔案可能已損毀。',
      passwordProtected: '這份 PDF 有密碼保護，無法在這裡開啟。',
      downloadOriginal: '下載原檔',
      contents: '目錄',
      noContents: '沒有目錄',
      noContentsHint: '這份 PDF 沒有目錄。',
      contentsUnreadable: '目錄無法讀取',
      entryUnavailable: '無法在這裡開啟',
      untitledEntry: '未命名'
    },
    epubOriginal: {
      navigation: '翻頁',
      contents: '目錄',
      download: '下載原檔',
      notice: '顯示效果可能與原書不同。',
      locating: '正在計算全書位置…',
      locationUnavailable: '無法顯示全書位置。',
      loading: '正在載入 EPUB 原檔…',
      unreadable: '這個 EPUB 已損壞，或這裡不支援。仍然可以下載原檔。',
      sectionFailed: '書中的這個部分無法顯示。可以改看其他部分，或下載原檔。'
    },
    fileOnly: {
      message: '此格式目前僅能下載。',
      openDetail: '前往書籍頁面下載'
    },
    comic: {
      page: '第 {page} 頁',
      unavailable: '第 {page} 頁無法顯示，可以繼續翻到下一頁。',
      empty: '這份內容沒有頁面。',
      choosePage: '選擇頁面',
      hintLtr: '下一頁：點右側、按 → 或向左滑。',
      hintRtl: '下一頁：點左側、按 ← 或向右滑。',
      hintTtb: '向下捲動繼續閱讀，或按 → 移動一個畫面。',
      pageSize: '頁面大小',
      fitHeight: '適合高度',
      fitWidth: '適合寬度',
      original: '原始大小',
      zoomIn: '放大',
      zoomOut: '縮小',
      resetZoom: '縮放 {zoom}%，重設為 100%',
      twoPages: '雙頁',
      firstPageAlone: '第一頁單獨',
      setCover: '設為封面',
      coverSet: '已將第 {page} 頁設為封面。',
    },
    seriesEnd: {
      label: '書末',
      finished: '本書完',
      position: '《{name}》第 {position} / {total} 本',
      continue: '繼續閱讀',
      resume: '從上次位置繼續',
      last: '已是系列最後一本',
      openSeries: '查看系列'
    },
    nextBook: '下一本',
    title: '閱讀器',
    progress: '進度：{percent}%',
    loadingContent: '內容載入中...',
    errors: {
      loadFailed: '載入閱讀器資料失敗',
      unknown: '未知錯誤'
    },
    controls: '閱讀操作列',
    controlsHint: '點一下中央叫出操作列，或按 Tab 再按 Enter',
    pagedControlsHint: '點一下中央叫出操作列，或按 Tab 再按 Enter · 點兩側翻頁',
    chapterNavigation: '章節導覽',
    previousChapter: '上一章',
    nextChapter: '下一章',
    chapterPosition: '第 {current} / {total} 章',
    actionsLabel: '閱讀器操作',
    decreaseFontSize: '縮小字體',
    increaseFontSize: '放大字體',
    search: {
      open: '搜尋這本書',
      label: '要在這本書裡找的文字',
      placeholder: '在這本書裡找',
      close: '關閉搜尋',
      results: '搜尋結果',
      showResults: '顯示搜尋結果',
      hint: '只在這台裝置上搜尋這本書的內文。',
      searching: '搜尋中…',
      none: '這本書裡找不到「{query}」。',
      count: '符合：{count} 處',
      limited: '只列出前 {count} 處。多輸入幾個字可以縮小範圍。',
      previous: '上一個',
      next: '下一個'
    },
    seek: {
      label: '全書位置',
      back: '返回剛才的位置',
      forward: '再次前進'
    },
    chooseFont: '選擇閱讀字型、主題與排版',
    fontDialog: {
      title: '閱讀字型、主題與排版',
      description: '選擇後會立即套用，並保存在這台裝置上。',
      optionsLabel: '可用閱讀字型',
      close: '關閉字型選擇',
      done: '完成',
      sample: '山海之間，靜靜讀一本好書。',
      themeHeading: '閱讀主題',
      themeOptionsLabel: '閱讀主題',
      typography: {
        heading: '排版',
        reset: '還原預設排版',
        sampleFirst: '山海之間，靜靜讀一本好書。窗邊留一盞燈，桌上放一壺茶，慢慢讀到夜深。',
        sampleSecond: '窗外的雨聲，陪著每一頁翻過去。',
        lineSpacing: {
          label: '行距',
          options: { compact: '緊密', standard: '標準', relaxed: '寬鬆' }
        },
        paragraphSpacing: {
          label: '段距',
          options: { none: '無', compact: '緊密', standard: '標準', relaxed: '寬鬆' }
        },
        firstLineIndent: {
          label: '首行縮排',
          options: { none: '無', 'two-characters': '兩字' }
        },
        pageMargin: {
          label: '頁邊距',
          options: { narrow: '窄', standard: '標準', wide: '寬' }
        },
        textAlign: {
          label: '對齊',
          options: { start: '靠左', justify: '左右對齊' }
        }
      },
      marginBackdrop: {
        label: '頁邊顯示書架背景',
        wideOnly: '視窗夠寬、紙張兩側有空間時才會顯示。',
        chooseFirst: '請先到書庫頁的「⋯」選單設定書架背景。'
      },
      pageTurnHeading: '翻頁',
      pageTurnLabel: '翻頁動畫',
      pagedLabel: '以翻頁取代捲動',
      themes: {
        light: '淺色',
        sepia: '米黃',
        dark: '深色'
      },
      fonts: {
        system: {
          label: '系統明體',
          description: '維持目前外觀，實際字型依裝置而異。'
        },
        'noto-serif-tc': {
          label: 'Noto Serif TC 明體',
          description: '跨平台一致、適合長篇正文閱讀的明體。'
        },
        'noto-sans-tc': {
          label: 'Noto Sans TC 黑體',
          description: '筆畫清楚、跨平台一致的無襯線字型。'
        }
      }
    },
    showChapters: '顯示章節',
    showBookDetail: '書籍詳情',
    chapterDialog: {
      title: '章節',
      closeLabel: '關閉章節對話框'
    },
    sections: {
      singleSectionTitle: '全文'
    },
    imageUnavailable: '插圖無法載入',
    externalImage: {
      notDownloaded: '圖片在網路上，尚未下載',
      download: '下載外部圖片'
    },
    autosaveFailed: '閱讀進度無法儲存，PlainShelf 將自動重試。',
    mobile: {
      gestureHint: '點按中央顯示工具列 · 左右滑動切換章節',
      pagedGestureHint: '點按中央顯示工具列 · 點按兩側或左右滑動翻頁',
      stripGestureHint: '點按頁面顯示工具列 · 上下捲動閱讀',
      showGestureHint: '顯示手勢說明',
      firstSection: '已是第一章',
      lastSection: '已是最後一章',
      backAgainToLeave: '再按一次返回即可離開閱讀器'
    }
  },
  shelfSource: {
    modeRemote: '其他裝置',
    modeRemoteHelp: '另一台 PlainShelf 的區網分享，或 NAS',
    modeQRHelp: '另一台 PlainShelf 的區網分享會顯示',
    pickPrompt: '書架放在哪裡？',
    groupThisDevice: '建立在這台裝置',
    groupThisComputer: '建立在這台電腦',
    groupThisBrowser: '在這個瀏覽器',
    groupElsewhere: '讀取其他地方（唯讀）',
    change: '更換',
    optional: '（選填）',
    kindLabel: '來源',
    plainshelf: '另一台 PlainShelf',
    webdav: 'WebDAV',
    urlLabel: '書架網址',
    urlPlaceholder: 'http://192.168.1.20:20001/dav/default_shelf/',
    urlHint: '書架資料夾的網址，也就是含有 books/ 的那一層。另一台 PlainShelf 的區網分享會顯示這個網址。',
    tokenLabel: 'Token',
    usernameLabel: '帳號（選填）',
    passwordLabel: '密碼或 token（選填）',
    secretHint: '存在這台裝置的安全儲存區，不會寫進書架清單。',
    checking: '檢查中…',
    shelfFound: '找到 {count} 本書。',
    unauthorized: 'token 錯誤：來源拒絕了這組憑證。',
    unavailable: '連不上這個來源。',
    checkFailed: '無法檢查這個網址。請確認它以 http:// 或 https:// 開頭，而且指向書架資料夾。',
    notAShelf: '這個網址沒有 books/ 資料夾，不是 PlainShelf 書架。',
    readOnlyHint: '以唯讀方式開啟。可以把書下載到這台裝置離線閱讀。'
  },
  mobileShelfForm: {
    title: '新增書架',
    modeServer: 'PlainShelf 伺服器',
    modePCloud: 'pCloud',
    modeLocal: '本機書架',
    modeLocalHelp: '存在這個 App 裡，離線可用、可編輯',
    modeServerHelp: '你自己架設的伺服器',
    modePCloudHelp: 'pCloud 帳號裡的書架資料夾',
    modeQR: '掃描 QR code 或貼上分享內容一次加入',
    modeRemote: '其他裝置',
    localHint: '存在這個 App 自己的儲存空間，離線也能用。解除安裝 App 或移除書架時，裡面的書會一起刪除。',
    localNameRequired: '請先為書架命名。',
    pcloud: {
      clientIdLabel: 'pCloud 應用程式金鑰',
      clientIdPlaceholder: '你的 app key',
      clientIdHint: 'PlainShelf 使用你自己的 pCloud 應用程式。請到 pCloud 開發者後台建立一個，並把 app key 貼在這裡。',
      clientIdRequired: '請先輸入 pCloud 應用程式金鑰。',
      authorize: '以 pCloud 授權',
      authorizing: '等待授權中…',
      cancel: '取消',
      authorized: '已授權（{host}）。',
      authorizedAccount: '已授權帳號：{account}（{host}）。',
      shelfRootLabel: '書架資料夾',
      shelfRootPlaceholder: '/PlainShelf/default-shelf',
      shelfRootHint: 'pCloud 上存放書架的資料夾，也就是含有 books/ 的那一層。',
      shelfRootRequired: '請先輸入書架資料夾。',
      picker: {
        browse: '瀏覽 pCloud…',
        title: '選擇書架資料夾',
        breadcrumbLabel: '資料夾路徑',
        rootLabel: 'pCloud',
        up: '↰ 上一層',
        loading: '載入中…',
        empty: '這個資料夾沒有子資料夾。',
        retry: '重試',
        currentPath: '已選擇：{path}',
        isShelf: '這個資料夾是書架：含有 books/。',
        notShelf: '這個資料夾沒有 books/，無法選取。請打開含有它的那一層。',
        confirm: '選擇這個資料夾',
        cancel: '取消'
      },
      verify: '檢查書架',
      verifying: '檢查中…',
      shelfFound: '找到 {count} 本書。',
      notAShelf: '該資料夾沒有 books/ 目錄，不是 PlainShelf 書架。',
      verifyRequired: '請先檢查書架再儲存。'
    },
    serverUrlLabel: '伺服器網址',
    serverUrlPlaceholder: 'http://192.168.1.10:20000',
    tokenLabel: '存取權杖（選填）',
    tokenPlaceholder: '伺服器啟用 protect_read 時才需要',
    tokenHint: '瀏覽與閱讀不需權杖。閱讀紀錄與閱讀時間一律記在這台裝置上。只有伺服器啟用 protect_read 時才需要填入。',
    loadShelves: '載入書架',
    loadingShelves: '連線中…',
    shelfLabel: '書架',
    shelfPlaceholder: '選擇書架',
    shelfLoadFirst: '請先載入書架',
    save: '加入書架',
    saveEdit: '儲存',
    saving: '儲存中…',
    serverUrlRequired: '請先輸入伺服器網址。',
    serverUrlInvalid: '這不是伺服器網址。請輸入像 http://192.168.1.10:20000 這樣的網址。',
    serverUnreachable: '連不上伺服器。請檢查網址和 port、確認執行伺服器的電腦已開啟，而且兩台裝置在同一個網路。',
    serverUnauthorized: '伺服器拒絕了存取權杖。請檢查上面的權杖，再重新載入書架。',
    serverHostRefused: '伺服器不接受這個主機名稱。請改用 IP 位址，或在伺服器的 allowed_origins 加入這個名稱。',
    serverFailed: '伺服器發生錯誤。請稍後再試；如果一直失敗，請查看伺服器上的 PlainShelf 記錄檔。',
    serverNotPlainShelf: '這個網址沒有 PlainShelf 伺服器。請檢查網址和 port。',
    shelfRequired: '請選擇一個書架。',
    editTitle: '編輯書架',
    nameLabel: '名稱',
    namePlaceholder: '客廳的伺服器',
    nameHint: '這個書架在這台裝置上顯示的名稱。',
    cancel: '取消',
    retargetHint: '更改書架的位置後，先前從它下載的書會留在裝置上但無法再開啟。'
  },
  mobileShelves: {
    title: '書架列表',
    description: '這台裝置可以開啟的所有書架。一次使用其中一個，切換時會重新啟動 App。',
    add: '新增書架',
    edit: '編輯',
    remove: '移除',
    active: '使用中',
    use: '改用這個書架',
    removeTitle: '要移除「{name}」嗎？',
    removeDescription: '從這個書架下載的書會從裝置上刪除。閱讀進度與紀錄會保留，日後重新加入時可以接續。',
    removeLocalDescription: '這個書架裡的所有書都會從裝置上永久刪除，無法復原。',
    localDetail: '存在這台裝置上',
    export: '匯出',
    exported: '已匯出。解壓縮後，桌面版或 server 可以直接當書架開啟。',
    lastExport: '上次匯出：{time}',
    neverExported: '尚未備份',
    localUninstallWarning: '本機書架會跟著 App 一起刪除。解除安裝前請先匯出成 zip，或在系統詢問時選擇保留 App 資料。',
    restoreTitle: '要從備份還原嗎？',
    restoreDescription: '如果你之前把本機書架匯出成 zip，可以把它還原到這台裝置。',
    restoreZip: '從備份 zip 還原',
    restoreSkip: '略過',
    importZip: '從 zip 匯入',
    imported: '已匯入成新的書架「{name}」。',
    importedName: '匯入的書架',
    errorBusy: '背景還有工作在進行，請稍後再試。',
    errorNotShelf: '這個 zip 不是 PlainShelf 書架：裡面沒有 books/ 資料夾。',
    errorUnsafePath: '這個 zip 含有指向書架外的路徑，所以沒有匯入。',
    errorTooLarge: '這個 zip 本身或解開後超過 512 MiB 的匯入上限。',
    errorNotZip: '這個檔案不是 zip。',
    removeConfirm: '移除',
    removeCancel: '先留著',
    lanShare: {
      title: '區網分享',
      description:
        '讓同一個 Wi-Fi 上的其他裝置用下方的網址和存取權杖唯讀讀取勾選的書架。分享期間通知列會一直顯示；{minutes} 分鐘沒有讀取或網路變更時會自動停止。關閉時 App 不開任何網路連接埠。',
      shelvesLabel: '要分享的書架',
      start: '開始分享',
      stop: '停止分享',
      urlLabel: '網址',
      tokenLabel: '存取權杖',
      ended: '分享已停止：{reason}',
      noWifi: '請先連上 Wi-Fi：只能在區網內分享。'
    }
  },
  importNotification: {
    title: '匯入完成',
    books: '已匯入 {count} 本。',
    booksWithFailures: '已匯入 {count} 本，{failed} 本失敗。',
    shelves: '已加入 {count} 個書架。',
    shelvesWithFailures: '已加入 {count} 個書架，{failed} 個失敗。'
  },
  libraryForms: {
    editBook: {
      title: '編輯中繼資料',
      closeLabel: '關閉中繼資料編輯器',
      basicInfo: '基本資訊',
      titleLabel: '書名',
      titlePlaceholder: '書名',
      authorsLabel: '作者（以逗號分隔）',
      authorsPlaceholder: '作者 A, 作者 B',
      organization: '整理',
      nsfw: {
        label: '成人內容',
        help: '設定頁的「顯示成人內容」關閉時，被標記的書完全不會被提供 —— 在開關重新打開前，它會從書庫消失。',
        fromFolder:
          '由 shelf.json 的資料夾規則「{path}」標記，該規則涵蓋其下所有書。要更動請編輯該檔案，或把這本書移出該資料夾。',
        fromFolderReason:
          '由 shelf.json 的資料夾規則「{path}」標記：{reason}。要更動請編輯該檔案，或把這本書移出該資料夾。'
      },
      publishedAt: '出版日期',
      series: {
        label: '系列',
        nameLabel: '系列名稱',
        namePlaceholder: '系列名稱',
        indexLabel: '集數',
        indexPlaceholder: '集數',
        help: '從既有系列挑選可避免同一系列出現不同寫法。集數可填 1.5 這類小數，把外傳排在兩集之間。清空名稱即移出系列。',
        nameRequired: '請填系列名稱，或清空集數。',
        indexInvalid: '請填 0 以上的數字作為這本書在系列中的集數。'
      },
      languageLabel: '語言',
      starRating: '星等',
      starValueOne: '1 星',
      starValueMany: '{count} 星',
      clearRating: '清除',
      tags: '標籤',
      tagsPlaceholder: '輸入標籤後按 Enter',
      tagsHelp: '按 Enter 或逗號新增標籤，點 × 可移除。',
      removeTag: '移除標籤「{tag}」',
      comment: '備註',
      commentPlaceholder: '關於這本書的筆記',
      commentHelp: '詳情頁會渲染 Markdown 與基本 HTML；儲存的是你輸入的原文。',
      commentPreviewShow: '顯示預覽',
      commentPreviewHide: '隱藏預覽',
      commentPreviewLabel: '備註預覽',
      commentPreviewEmpty: '目前沒有可預覽的內容。',
      identifiers: '識別碼',
      identifierKeyPlaceholder: 'isbn',
      identifierValuePlaceholder: '9787020002207',
      identifierKeyLabel: '第 {index} 個識別碼名稱',
      identifierValueLabel: '第 {index} 個識別碼內容',
      removeIdentifier: '移除識別碼「{name}」',
      addIdentifier: '新增識別碼',
      save: '儲存中繼資料',
      saving: '儲存中...',
      discard: {
        title: '要捨棄未儲存的變更嗎？',
        message: '你有尚未儲存的變更，要捨棄嗎？',
        confirm: '捨棄',
        cancel: '繼續編輯'
      },
      loading: '載入書籍中繼資料中...',
      loadFailed: '載入中繼資料失敗',
      saveFailed: '儲存中繼資料失敗',
      conflict: '這本書已在別處被修改，這次沒有儲存。你輸入的內容仍保留在表單中：可以保留修改，只把你改過的欄位存到最新資料上；或重新載入，以最新資料取代這些輸入。',
      conflictKeep: '保留我的修改並重新存檔',
      conflictReload: '重新載入最新資料',
      overwrite: {
        title: '要取代另一邊的修改嗎？',
        message: '以下欄位在別處也被修改過。存檔會以你的值取代那些內容。',
        confirm: '以我的值存檔',
        theirs: '別處存下的值：{value}',
        mine: '你的值：{value}',
        empty: '（空白）',
        marked: '已標記',
        notMarked: '未標記',
        fields: {
          title: '書名',
          authors: '作者',
          published_at: '出版日期',
          series: '系列',
          nsfw: '成人內容',
          star: '星等',
          language: '語言',
          tags: '標籤',
          comment: '備註',
          identifiers: '識別碼'
        }
      }
    },
    newBook: {
      title: '新增空白書籍',
      closeLabel: '關閉新增空白書籍對話框',
      description: '只用書名建立一本空白的 TXT 書籍。',
      titleLabel: '書名',
      titlePlaceholder: '請輸入書名',
      create: '建立',
      creating: '建立中...',
      createFailed: '建立空白書籍失敗。'
    },
    importBook: {
      title: '匯入書籍',
      done: '完成',
      startReading: '開始閱讀',
      closeLabel: '關閉匯入對話框',
      description: '上傳 TXT、Markdown、EPUB、FB2、CBZ 或 PDF 檔案來建立新書，也可以把檔案拖曳到這裡。Kindle、KEPUB、CBR、CB7、CBT、DJVU 與 DOCX 檔案只保存原檔：可以再下載，但不能在 PlainShelf 閱讀。',
      descriptionMobile: '選擇 TXT、Markdown、EPUB、FB2、CBZ 或 PDF 檔案來建立新書。Kindle、KEPUB、CBR、CB7、CBT、DJVU 與 DOCX 檔案只保存原檔：可以再下載，但不能在 PlainShelf 閱讀。',
      fileLabel: '書籍檔案',
      advanced: '進階：這次匯入的轉換方式',
      groups: {
        count: '{count} 個檔案',
        original: '原檔',
        reading: '閱讀版',
        kept: '原封不動保留',
        asText: '存成文字',
        originalOnly: '只保存',
        notReadable: '不能在 PlainShelf 閱讀，只能下載',
        readDirectly: '直接閱讀',
        toPages: '漫畫頁面',
        toPagesOrMarkdown: '漫畫頁面；沒有頁面圖片時改用 Markdown',
        toMarkdown: '保留章節的文字（Markdown）',
        toPlain: '純文字'
      },
      skipped: {
        title: '不支援，不會匯入',
        supported: '支援的格式：{extensions}'
      },
      convertTo: '轉換成',
      presetMarkdown: 'Markdown（章節標題）',
      presetPlain: '純文字',
      presetImages: '漫畫頁面（圖片）',
      imagesHint: '每張頁面圖片會變成一頁漫畫，並略過封面頁。只要有頁面含文字，匯入就會失敗。',
      plainHint:
        '純文字沒有章節導覽，也不支援 Markdown 圖片。日後仍可另外建立分章的 Markdown 內容，不會動到這份 TXT。',
      includeDescription: '正文開頭放入書籍簡介',
      selectedFiles: '已選檔案',
      fileStatus: '狀態：',
      targetShelf: '書會加入「{name}」書架。',
      submit: '匯入',
      retry: '重試未完成的檔案',
      submitting: '匯入中...',
      progress: '第 {current} / {total} 本：{filename}',
      abort: '中止',
      aborting: '中止中...',
      statuses: {
        pending: '等待中',
        importing: '匯入中',
        success: '已匯入',
        failed: '失敗',
        cancelled: '已取消'
      },
      errors: {
        noFiles: '請至少選擇一個書籍檔案。',
        unsupportedExtension: '無法匯入這種檔案。支援的類型：{extensions}。',
        damaged: '檔案損壞或不是有效的 {format}。請重新下載或複製一份，再匯入新的檔案。',
        tooLarge: '檔案超過 {limit_mb} MB 的匯入上限。請分割檔案，或改用較小的版本。',
        contentTooLarge: '檔案的頁數或內容超過 PlainShelf 能匯入的上限。請分割成較小的檔案。',
        notComic: '這個 EPUB 無法轉成漫畫頁面。請改成轉換為 Markdown 或純文字。',
        encoding: 'PlainShelf 無法讀取這個檔案的文字編碼（{encoding}）。請另存成 UTF-8，再重新匯入。',
        unknown: '無法匯入這個檔案，請再試一次。',
        allFailed: '匯入失敗。',
        someFailed: '有 {count} 個檔案失敗。',
        cancelled: '匯入已取消。'
      },
      results: {
        one: '已匯入 1 本書。',
        skipped: '略過 {count} 個不支援的檔案：{files}',
        notConverted: '有 {count} 個檔案無法轉換，只保存了原檔：{files}。原因寫在書籍頁面。',
        many: '已匯入 {count} 本書。',
        partial: '已匯入 {count} 本書，共 {total} 本。'
      }
    }
  },
  sources: {
    list: {
      title: '內容',
      total: '共 {count} 個',
      create: '新增',
      creating: '建立中...',
      loading: '載入內容中...',
      empty: '尚無內容。',
      listLabel: '書籍內容',
      current: '使用中',
      delete: '刪除',
      deleteLabel: '刪除內容 {name}'
    },
    format: {
      legacy: '舊格式'
    },
    formatActions: {
      manualMarkdown: '手動 TXT → MD',
      regexMarkdown: '正規表示式 → MD',
      noChapters: '預設樣式找不到章節標題；請在正規表示式 → MD 裡改用符合這本書的樣式。',
      lineCountMarkdown: '固定行數 → MD',
      plainText: '建立純文字內容',
      plainTextHelp: '標題階層與章節導覽會遺失。'
    },
    derive: {
      presetLabel: '轉換成',
      presetMarkdown: 'Markdown（章節標題）',
      presetPlain: '純文字',
      presetImages: '漫畫頁面（圖片）',
      includeDescription: '把書籍簡介放在開頭',
      setCurrent: '之後改讀新產生的版本',
      convert: '從原檔轉換',
      splitPages: '重新拆頁',
      busy: '轉換中...'
    },
    externalImages: {
      button: '外部圖片 {count}',
      title: '外部圖片',
      intro: {
        other: '這份內容有 {count} 張圖片放在別的網站上。下載後會和書存在一起。'
      },
      ipNotice: '下載時會連到以上網站，對方會看到你的 IP 位址。',
      siteCount: {
        other: '{count} 張'
      },
      download: {
        other: '下載 {count} 張'
      },
      progress: '已處理 {done} / {total}',
      currentSite: '正在從 {host} 下載',
      cancelDownload: '取消下載',
      downloaded: {
        other: '已下載 {count} 張，套用後存進這本書。'
      },
      noneDownloaded: '沒有下載到任何圖片。',
      failed: {
        other: '{count} 張沒有下載成功，請選擇要保留連結或刪除。'
      },
      places: '{chapter}，這份內容共用到 {count} 次',
      keep: '保留連結',
      delete: '刪除',
      keepAll: '全部保留',
      deleteAll: '全部刪除',
      retry: '重試',
      notAppliedYet: '按下套用前，書的內容不會改變。',
      close: '關閉',
      apply: '套用：存入 {stored} 張、刪除 {deleted} 張',
      applying: '儲存中...',
      reasons: {
        EXTERNAL_IMAGE_NOT_IN_SOURCE: '這份內容裡已經沒有這個連結',
        EXTERNAL_IMAGE_INVALID_URL: '連結不是有效的網址',
        EXTERNAL_IMAGE_BLOCKED: '位址在私人網路內，PlainShelf 不會連線',
        EXTERNAL_IMAGE_NOT_FOUND: '圖片已不存在（404）',
        EXTERNAL_IMAGE_REFUSED: '網站拒絕提供圖片',
        EXTERNAL_IMAGE_TIMEOUT: '網站太久沒有回應',
        EXTERNAL_IMAGE_UNREACHABLE: '連不上網站',
        EXTERNAL_IMAGE_TOO_LARGE: '圖片超過 20 MB',
        EXTERNAL_IMAGE_UNSUPPORTED_TYPE: '不是 JPG、PNG、WebP 或 GIF 圖片',
        unknown: '下載失敗'
      },
      errors: {
        changed: '這份內容已在別處修改，所以沒有儲存。請重新整理頁面後再下載一次。',
        apply: '圖片無法儲存，書的文字沒有改變。',
        unconfirmed: '儲存時連線中斷。請重新整理頁面，確認變更是否已儲存。'
      }
    },
    fileSource: {
      readOnly: '保留匯入時的原檔',
      notice: '這份內容保留匯入時的原檔，無法在這裡編輯或轉換。',
      fb2Notice: '這份內容保留匯入時的 FB2 原檔，無法編輯；閱讀時使用由它轉換出來的版本。',
      archiveNotice: '這份內容保留匯入時的 EPUB 或 CBZ 原檔。閱讀時使用由它產生的版本，所以無法編輯，也不能設為目前版本。'
    },
    editor: {
      loading: '載入內容中...',
      noSelection: '請先選擇一份內容再開始編輯。',
      dirty: '有未儲存的變更',
      clean: '沒有待儲存的變更',
      setCurrent: '設為使用中',
      settingCurrent: '設定中...',
      contentLabel: '內容文字',
      find: {
        groupLabel: '尋找與取代',
        toggle: '尋找',
        findLabel: '尋找',
        findPlaceholder: '搜尋文字',
        replaceLabel: '取代',
        replacePlaceholder: '取代為',
        scopeLabel: '範圍',
        scopeSection: '目前章節',
        scopeSource: '整份內容',
        caseSensitive: '大小寫相符',
        wholeWord: '全字比對',
        regexp: '正規表示式',
        previous: '上一個',
        next: '下一個',
        replace: '取代',
        replaceAll: '全部取代',
        noMatches: '沒有符合的結果。',
        matchOrdinal: '第 {ordinal} 個，共 {total} 個。',
        matchCount: '共 {total} 個符合。',
        replacedOne: '已取代 1 處。',
        replacedMany: '已取代 {count} 處。',
        replacedOneNoneRemain: '已取代 1 處，沒有其他符合的結果。',
        replacedOneThenMatch: '已取代 1 處。第 {ordinal} 個，共 {total} 個。',
        replacedOneThenCount: '已取代 1 處。共 {total} 個符合。',
        invalidRegexp: '這個正規表示式不合法。',
        announce: {
          currentMatch: '目前的符合項目',
          onLine: '位於行號',
          replacedOnLine: '已取代第 $ 行的符合項目',
          replacedMatches: '已取代 $ 處'
        }
      }
    },
    pages: {
      title: '頁面',
      direction: '翻頁方向',
      ltr: '由左到右',
      rtl: '由右到左',
      ttb: '由上到下（條漫）',
      addAtEnd: '在最後加入頁面',
      addAfter: '在第 {number} 頁之後加入頁面',
      count: '共 {count} 頁',
      saving: '儲存中...',
      autosave: '頁面變更會立即儲存',
      hint: '拖曳頁面可調整順序。選取一頁後，新加入的頁面會放在它後面。',
      pageLabel: '第 {number} 頁',
      missing: '缺頁',
      moveEarlier: '往前移',
      moveLater: '往後移',
      delete: '刪除頁面',
      removeMissing: '移除缺頁',
      deleteTitle: '刪除頁面',
      deleteConfirm: '刪除',
      deleteQuestion: '要刪除這一頁和它的圖檔嗎？',
      removeMissingQuestion: '要把這個缺頁從清單移除嗎？',
      empty: '這份內容還沒有頁面。',
      unlistedTitle: '未排入',
      unlistedHelp: '這些圖片在內容資料夾裡，但不在閱讀順序中。',
      addToList: '加到最後',
      reload: '重新載入頁面',
      errors: {
        load: '載入頁面失敗',
        save: '儲存頁面順序失敗',
        add: '加入頁面失敗',
        delete: '刪除頁面失敗',
        direction: '變更翻頁方向失敗',
        conflict: '頁面清單在載入後被改過了，請重新載入後再編輯。'
      }
    },
    conversion: {
      confirm: '建立內容',
      busy: '建立中...',
      titles: {
        manualMd: '建立分章的 Markdown 內容',
        regexMd: '把標題行轉成章節',
        lineCountMd: '依固定長度分割章節',
        plainText: '建立純文字內容'
      },
      descriptions: {
        manualMd: '把目前的 TXT 內容複製成 Markdown 草稿。建立之後可以在內容編輯器裡自行加上 H2 章節。',
        regexMd: '符合的標題行會改寫成 Markdown 的 H2 標題。',
        lineCountMd: '每個預覽到的分界處都會插入一個 H2「Part N」標題。',
        plainText: 'Markdown 標記會被移除，標題階層與章節導覽會遺失。'
      },
      patternLabel: '章節標題的正規表示式',
      patternHelp: '第 1 個擷取群組會成為 H2 標題；沒有擷取群組時，會使用整個符合的內容。',
      lineCountLabel: '每章行數',
      previewTitle: '預覽',
      emptySource: '（內容是空的）',
      setCurrent: '把新內容設為使用中',
      summaries: {
        manualMdOne: 'Markdown 草稿一開始會有 1 個 H2 章節。',
        manualMdMany: 'Markdown 草稿一開始會有 {count} 個 H2 章節。',
        regexMd: '會建立 {count} 個 H2 章節標題。',
        lineCountMd: '會插入 {count} 個 H2 章節標題。',
        plainText: '會建立一個沒有章節結構的 TXT 段落。'
      },
      hints: {
        enterPattern: '輸入正規表示式即可預覽會建立的章節。',
        noMatches: '沒有比對到章節標題行，換一個 pattern 試試。'
      },
      errors: {
        invalidLineCount: '每章行數必須是正整數。',
        previewFailed: '無法預覽這個轉換。'
      }
    },
    page: {
      title: '編輯書籍內容',
      back: '返回',
      save: '儲存',
      saveDirty: '儲存*',
      saving: '儲存中...',
      loading: '載入內容中...',
      panelsLabel: '內容編輯器面板',
      paneSources: '內容',
      paneEditor: '編輯器',
      paneChapters: '章節',
      discard: {
        title: '要捨棄未儲存的變更嗎？',
        message: '你有尚未儲存的變更，要捨棄嗎？',
        confirm: '捨棄',
        cancel: '繼續編輯'
      },
      deleteSource: {
        title: '要刪除這份內容嗎？',
        confirm: '刪除',
        question: '確定要刪除內容「{name}」嗎？這個動作無法復原。',
        dirtyWarning: '你有尚未儲存的變更，將會遺失。',
        archiveWarning: '這是匯入時保留的原檔。刪除後，就不能再從原檔重新轉換這本書。'
      },
      renameChapter: {
        title: '重新命名章節',
        confirm: '重新命名',
        titleLabel: '章節標題'
      },
      mergeChapter: {
        title: '要合併章節嗎？',
        confirm: '合併',
        question: '移除 H2 標題「{title}」，並把它的內文與相鄰段落合併？'
      },
      messages: {
        sourceSaved: '內容已儲存。',
        currentUpdated: '已更新使用中的內容。',
        derivedCreated: '已建立衍生內容。',
        imagesSaved: '外部圖片已更新。'
      },
      errors: {
        loadSources: '載入內容失敗',
        loadContent: '載入內容文字失敗',
        save: '儲存內容失敗',
        setCurrent: '設定使用中內容失敗',
        create: '建立內容失敗',
        createDerived: '建立衍生內容失敗',
        derive: '從原檔轉換失敗',
        delete: '刪除內容失敗'
      }
    },
    chapters: {
      title: '章節',
      chapterCount: '{count} 個章節',
      add: '新增',
      allMarker: '全部',
      wholeSource: '整份內容',
      rename: '重新命名',
      merge: '合併',
      empty: '尚無章節。'
    }
  },
  notFound: {
    title: '找不到頁面',
    description: '這個網址沒有對應的內容。可能已經改名，或是連結過期了。',
    backToLibrary: '回到書庫'
  }
} as const;

export default zhHant;
