import { Injectable } from "@nestjs/common";
import { filter, map, race, Subject, take, timer } from "rxjs";

@Injectable()
export class AttendanceChangesService {
  private readonly changes = new Subject<Set<string>>();

  publish(coordinatorId: string, userId: string, assistants: { userId: string }[] = []) {
    this.changes.next(new Set([coordinatorId, userId, ...assistants.map(a => a.userId)]));
  }

  wait(userId: string) {
    return race(
      this.changes.pipe(
        filter(recipients => recipients.has(userId)),
        map(() => ({ changed: true })),
      ),
      timer(25_000).pipe(map(() => ({ changed: false }))),
    ).pipe(take(1));
  }
}
