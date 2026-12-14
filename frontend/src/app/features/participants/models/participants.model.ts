export interface ContestHistoryEntry {
  name: string;
  date: string | null;
  coordinator: { name: string };
}

export interface DirectoryParticipant {
  id: string;
  name: string;
  contests: ContestHistoryEntry[];
  hasEventWithCoordinator: boolean;
  workedWithCoordinator: boolean;
}
