import { test } from "node:test";
import assert from "node:assert/strict";
import { of, Subject, throwError } from "rxjs";
import { LoadRetry } from "../src/app/core/services/load-retry.ts";

const fail = () => throwError(() => ({ status: 503 }));

test("um único alerta repete somente as consultas que falharam e aguarda as dependências", async () => {
  let retry;
  let dialogs = 0, events = 0, functions = 0, profile = 0;
  const loads = new LoadRetry(fn => { retry = fn; dialogs++; }, () => assert.fail());
  const roster = new Subject();
  loads.track(() => ++profile && of("perfil")).subscribe();
  loads.track(() => ++functions < 3 ? fail() : of("funções")).subscribe();
  loads.track(() => ++events < 2 ? fail() : of("eventos")).subscribe(() => {
    loads.track(() => roster).subscribe();
  });
  await Promise.resolve();
  assert.equal(dialogs, 1);
  const first = retry();
  await Promise.resolve();
  assert.equal(loads.visible, true);
  roster.complete();
  assert.equal(await first, false);
  assert.equal(loads.visible, true);
  assert.equal(await retry(), true);
  assert.equal(loads.visible, false);
  assert.deepEqual([dialogs, events, functions, profile], [1, 2, 3, 1]);
});

test("sair da conta cancela o carregamento sem repetir consultas da sessão anterior", async () => {
  let closed = 0;
  const loads = new LoadRetry(() => {}, () => closed++);
  const sub = loads.track(fail).subscribe();
  await Promise.resolve();
  loads.cancel();
  await Promise.resolve();
  assert.equal(sub.closed, true);
  assert.equal(closed, 1);
});

test("erros de autorização seguem para o tratamento de sessão", async () => {
  const loads = new LoadRetry(() => assert.fail(), () => assert.fail());
  let status;
  loads.track(() => throwError(() => ({ status: 401 }))).subscribe({ error: e => status = e.status });
  await Promise.resolve();
  assert.equal(status, 401);
  assert.equal(loads.visible, false);
});
