import { Temporal, Intl as TemporalIntl } from '@js-temporal/polyfill';

(globalThis as any).Temporal = Temporal;
(globalThis as any).Intl.DateTimeFormat = TemporalIntl.DateTimeFormat;
