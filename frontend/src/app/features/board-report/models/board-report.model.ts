export interface BoardMember {
  id: string;
  name: string;
  phone: string | null;
}

export interface BoardAccount extends BoardMember {
  email: string;
  canManage: boolean;
}

export interface BoardEventReport {
  id: string;
  name: string;
  organizer: string | null;
  date: string | null;
  present: number;
  absent: number;
}
