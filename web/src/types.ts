export type Role = 'admin' | 'child';

export interface User {
  id: number;
  name: string;
  role: Role;
  color: string;
  avatar: string;
  active?: number | boolean;
  earns?: boolean;
}

export interface Account {
  id: number;
  name: string;
  role: Role;
  color: string;
  avatar: string;
}

export interface FamilyUser extends Account {
  active: boolean;
  earns: boolean;
  createdAt: string;
  hasPin: boolean;
  entryCount: number;
}

export type TaskFrequency = 'daily' | 'weekly' | 'special';
export type WeeklyStatus = 'pending' | 'done' | 'missed';

export interface TaskMeta {
  id: number;
  name: string;
  icon: string;
  rateCents: number;
  active: boolean;
  deleted: boolean;
  frequency?: TaskFrequency;
  subtasks?: string[];
  specialDate?: string | null;
}

export interface Cheer {
  id: number;
  fromUserId: number;
  fromName: string;
  fromAvatar: string;
  toUserId: number;
  emoji: string;
  label: string;
  createdAt: string;
  seenAt: string | null;
}

export interface NotifyPrefs {
  reminder: boolean;
  special: boolean;
  cheer: boolean;
  weekly: boolean;
}

export interface TaskRow {
  taskId: number;
  name: string;
  icon: string;
  count: number;
  rateCents: number | null;
  amountCents: number;
  active?: boolean;
  deleted?: boolean;
  frequency?: TaskFrequency;
}

export interface ChildSummary {
  userId: number;
  name: string;
  color: string;
  avatar: string;
  active?: boolean;
  rows: TaskRow[];
  totalCents: number;
  totalCount: number;
}

export interface DayCell {
  counts: Record<string, number>;
  notes: Record<string, string>;
  totalCents: number;
  totalCount: number;
}

export interface MonthDay {
  date: string;
  weekday: number;
  byChild: Record<string, DayCell>;
}

export interface MonthView {
  year: number;
  month: number;
  status: 'open' | 'closed';
  closedAt: string | null;
  closedBy: string | null;
  isCurrent: boolean;
  tasks: TaskMeta[];
  children: ChildSummary[];
  days: MonthDay[];
  canEdit: boolean;
}

export interface Streak {
  current: number;
  best: number;
}

export interface HomeChild {
  id: number;
  name: string;
  color: string;
  avatar: string;
  counts: Record<string, number>;
  notes: Record<string, string>;
  subtasksDone: Record<string, string[]>;
  weeklyStatus: Record<string, WeeklyStatus>;
  totalCents: number;
  totalCount: number;
  streak: Streak;
  monthCents: number;
  balanceCents: number;
  totalHistorical: number;
}

export interface HomeData {
  date: string;
  today: string;
  timezone: string;
  monthClosed: boolean;
  weekStart: string;
  sundayDate: string;
  weeklyMonthClosed: boolean;
  vacation: { from: string; to: string; active: boolean };
  tasks: TaskMeta[];
  weeklyTasks: TaskMeta[];
  children: HomeChild[];
  unreadCheers: Cheer[];
  viewerRole: Role | null;
}

export interface VersionInfo {
  version: string;
  buildId: string;
}

export interface SettingsData {
  familyName: string;
  timezone: string;
  reminderTime: string;
  remindersEnabled: boolean;
  weeklyReminderEnabled: boolean;
  weeklyReminderTime: string;
  specialNotifyEnabled: boolean;
  backupsEnabled: boolean;
  vacation: { from: string; to: string };
  backup: { lastDate: string | null; lastAt: string | null };
  isAdmin: boolean;
  version: VersionInfo;
}

export interface Payment {
  id: number;
  amountCents: number;
  date: string;
  note: string;
  createdAt: string;
  createdByName: string | null;
}

export interface Adjustment {
  id: number;
  amountCents: number;
  reason: string;
  date: string;
  createdAt: string;
  createdByName: string | null;
}

export interface MonthHistoryCell {
  month: number;
  status: 'open' | 'closed' | 'future';
  totalCents: number;
  totalCount: number;
}

export interface MoneyChild {
  userId: number;
  name: string;
  color: string;
  avatar: string;
  active: boolean;
  totalEarnedCents: number;
  totalPaidCents: number;
  adjustmentsCents: number;
  balanceCents: number;
  payments: Payment[];
  adjustments: Adjustment[];
  months: MonthHistoryCell[];
  yearTotalCents: number;
  yearTotalCount: number;
}

export interface MoneyData {
  year: number;
  children: MoneyChild[];
}

export interface Goal {
  id: number;
  userId: number;
  name: string;
  icon: string;
  targetCents: number;
  createdAt: string;
}

export interface GoalsData {
  goals: Goal[];
  children: { userId: number; name: string; color: string; avatar: string; balanceCents: number }[];
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  icon: string;
  earned: boolean;
  current: number;
  target: number;
  unit: string;
}

export interface ChildAchievements {
  userId: number;
  name: string;
  color: string;
  avatar: string;
  totalCount: number;
  streak: Streak;
  achievements: Achievement[];
}

export interface AchievementsData {
  children: ChildAchievements[];
}

export interface AuditRow {
  id: number;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
  userName: string | null;
}

export interface PushKeyResponse {
  publicKey: string;
}
