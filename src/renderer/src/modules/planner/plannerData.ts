import type { PlannerData, WeekPlannerData } from '@shared/types'

export interface Retrospective {
  nextWeek: string
}

export type { PlannerData, WeekPlannerData }

export const EMPTY_WEEK_DATA: WeekPlannerData = {
  projects: [],
  events: [],
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
}
