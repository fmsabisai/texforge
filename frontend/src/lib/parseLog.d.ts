import type { Diagnostic } from './types';
export function parseTexLog(log: string, mainFile?: string): { errors: Diagnostic[]; warnings: Diagnostic[] };
export function parseBlg(blg: string, file?: string): { errors: Diagnostic[]; warnings: Diagnostic[] };
