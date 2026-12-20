import { Injectable } from "@nestjs/common";
import { filter, map, race, Subject, take, timer } from "rxjs";

@Injectable()
export class AttendanceChangesService {
  private readonly changes = new Subject<{ coordinatorId: string; userId: string }>();

  publish(coordinatorId: string, userId: string) {
    this.changes.next({ coordinatorId, userId });
  }

  wait(userId: string) {
    return race(
      this.changes.pipe(
        filter(change => change.coordinatorId === userId || change.userId === userId),
        map(() => ({ changed: true })),
      ),
      timer(25_000).pipe(map(() => ({ changed: false }))),
    ).pipe(take(1));
  }
}
