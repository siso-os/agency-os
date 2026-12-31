export const SCREEN_BLOCKS: string[];
export function resolveBuildJobs(opts?: {
  jobsArg?: string | number;
  env?: NodeJS.ProcessEnv;
  count?: number;
}): number;
export function buildScreens(opts?: {
  blocks?: string[];
  out?: string | null;
  jobs?: string | number;
  env?: NodeJS.ProcessEnv;
}): Promise<{ blocks: string[]; jobs: number; built: Array<{ id: string; dest: string; files: string[] }> }>;
