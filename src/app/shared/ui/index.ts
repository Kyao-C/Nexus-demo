import { NxBadge, NxStatus, NxAvatar, NxProgress, NxToneIcon } from './badge';
import { NxCell, NxTable } from './data-table';
import { NxIcon } from './icon';
import { NxConfirmHost, NxDrawer, NxEmpty, NxModal, NxPageHeader, NxSkeleton, NxStat, NxStepper, NxTabs, NxToastHost } from './layout-ui';
import { NxMap } from './map';
import { NxClickOutside, NxLogo, NxTenantLogo } from './misc-ui';
import { NxBarChart, NxDonut, NxFunnel, NxLineChart, NxSparkline } from '../charts/charts';
import { TranslatePipe } from '../../core/i18n/i18n.service';
import { AgoPipe, XofPipe } from '../pipes/format.pipes';

export * from './badge';
export * from './data-table';
export * from './icon';
export * from './icons';
export * from './layout-ui';
export * from './map';
export * from './misc-ui';
export * from '../charts/charts';
export * from '../pipes/format.pipes';

/** Kit UI Nexus : à importer dans les composants (`imports: [...NX_UI]`). */
export const NX_UI = [
  NxIcon, NxBadge, NxStatus, NxAvatar, NxProgress, NxToneIcon, NxTable, NxCell, NxPageHeader, NxStat, NxEmpty, NxSkeleton, NxModal, NxDrawer, NxTabs, NxStepper,
  NxMap, NxClickOutside, NxLogo, NxTenantLogo, NxSparkline, NxLineChart, NxBarChart, NxDonut, NxFunnel, XofPipe, AgoPipe, TranslatePipe,
] as const;

export const NX_HOSTS = [NxToastHost, NxConfirmHost] as const;
