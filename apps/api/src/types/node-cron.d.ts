declare module "node-cron" {
  export interface ScheduleOptions {
    timezone?: string;
    scheduled?: boolean;
    recoverMissedExecutions?: boolean;
    runOnInit?: boolean;
  }

  export interface ScheduledTask {
    start(): void;
    stop(): void;
    destroy?(): void;
  }

  export function schedule(
    expression: string,
    func: () => void | Promise<void>,
    options?: ScheduleOptions,
  ): ScheduledTask;
}
