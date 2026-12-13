import { defer, finalize, Observable, retry, Subject, takeUntil, throwError } from "rxjs";

// Mantém as assinaturas originais, inclusive das consultas iniciadas por outra resposta.
export class LoadRetry {
  private readonly retryClick = new Subject<void>();
  private readonly cancelled = new Subject<void>();
  private readonly waiting = new Set<symbol>();
  private pending = 0;
  private finish?: (success: boolean) => void;
  private scheduled = false;
  private dialog = false;

  private readonly open: (retry: () => Promise<boolean>) => void;
  private readonly close: () => void;

  constructor(open: (retry: () => Promise<boolean>) => void, close: () => void) {
    this.open = open;
    this.close = close;
  }

  get visible() { return this.dialog; }

  track<T>(request: () => Observable<T>): Observable<T> {
    return defer(() => {
      const id = Symbol();
      this.pending++;
      return defer(() => {
        this.waiting.delete(id);
        return request();
      }).pipe(
        retry({
          delay: (error) => {
            // Falhas de autorização e de regras de negócio exigem outra ação.
            const status = error?.status;
            if (status >= 400 && status < 500 && status !== 408 && status !== 429)
              return throwError(() => error);
            this.waiting.add(id);
            this.check();
            return this.retryClick;
          },
        }),
        takeUntil(this.cancelled),
        finalize(() => {
          this.pending--;
          this.waiting.delete(id);
          this.check();
        }),
      );
    });
  }

  cancel() {
    this.cancelled.next();
  }

  private check() {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      if (this.pending !== this.waiting.size) return;
      if (this.finish) {
        const success = this.pending === 0;
        this.dialog = !success;
        this.finish(success);
        this.finish = undefined;
      } else if (this.pending && !this.dialog) {
        this.dialog = true;
        this.open(() => new Promise<boolean>((resolve) => {
          this.finish = resolve;
          this.retryClick.next();
        }));
      } else if (!this.pending && this.dialog) {
        this.dialog = false;
        this.close();
      }
    });
  }
}
