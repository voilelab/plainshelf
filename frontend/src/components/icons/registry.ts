import IconCheck from '~icons/tabler/check';
import IconChevronDown from '~icons/tabler/chevron-down';
import IconChevronRight from '~icons/tabler/chevron-right';
import IconChevronUp from '~icons/tabler/chevron-up';
import IconCloud from '~icons/tabler/cloud';
import IconDevices from '~icons/tabler/devices';
import IconFile from '~icons/tabler/file';
import IconFolder from '~icons/tabler/folder';
import IconFolderPlus from '~icons/tabler/folder-plus';
import IconQrcode from '~icons/tabler/qrcode';
import IconSearch from '~icons/tabler/search';
import IconServer from '~icons/tabler/server';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconArrowBackUp from '~icons/tabler/arrow-back-up';
import IconArrowForwardUp from '~icons/tabler/arrow-forward-up';
import IconBaselineDensityMedium from '~icons/tabler/baseline-density-medium';
import IconBooks from '~icons/tabler/books';
import IconCopy from '~icons/tabler/copy';
import IconDownload from '~icons/tabler/download';
import IconFileText from '~icons/tabler/file-text';
import IconHistory from '~icons/tabler/history';
import IconInfoCircle from '~icons/tabler/info-circle';
import IconLayoutDashboard from '~icons/tabler/layout-dashboard';
import IconLayoutGrid from '~icons/tabler/layout-grid';
import IconLayoutSidebar from '~icons/tabler/layout-sidebar';
import IconListDetails from '~icons/tabler/list-details';
import IconMenu2 from '~icons/tabler/menu-2';
import IconPlus from '~icons/tabler/plus';
import IconSettings from '~icons/tabler/settings';
import IconSortAscending from '~icons/tabler/sort-ascending';
import IconSortDescending from '~icons/tabler/sort-descending';
import IconStack2 from '~icons/tabler/stack-2';
import IconTrash from '~icons/tabler/trash';
import IconVersions from '~icons/tabler/versions';

export const ICONS = {
  dashboard: IconLayoutDashboard,
  library: IconBooks,
  'no-folder': IconFile,
  'recently-read': IconHistory,
  series: IconStack2,
  'duplicate-content': IconCopy,
  'similar-content': IconVersions,
  trash: IconTrash,
  downloads: IconDownload,
  logs: IconFileText,
  settings: IconSettings,
  'view-list': IconListDetails,
  'view-card': IconLayoutGrid,
  'view-title': IconBaselineDensityMedium,
  'view-spine': IconBooks,
  menu: IconMenu2,
  sidebar: IconLayoutSidebar,
  plus: IconPlus,
  info: IconInfoCircle,
  back: IconArrowLeft,
  'jump-back': IconArrowBackUp,
  'jump-forward': IconArrowForwardUp,
  check: IconCheck,
  'chevron-down': IconChevronDown,
  'chevron-right': IconChevronRight,
  'chevron-up': IconChevronUp,
  cloud: IconCloud,
  devices: IconDevices,
  folder: IconFolder,
  'folder-plus': IconFolderPlus,
  qrcode: IconQrcode,
  search: IconSearch,
  server: IconServer,
  'sort-ascending': IconSortAscending,
  'sort-descending': IconSortDescending
} as const;

export type IconName = keyof typeof ICONS;
