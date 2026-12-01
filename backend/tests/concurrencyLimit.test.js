// concurrencyLimit 的單元測試。
// 為什麼不用真的 ffmpeg 轉檔來測：轉檔時間不固定，測試會時好時壞。
// 這裡自己做一個「我說完成才完成」的假 handler，就能精準控制同時有幾個請求在跑
const express = require('express');
const http = require('node:http');
const request = require('supertest');
const concurrencyLimit = require('../middlewares/concurrencyLimit');
const errorHandler = require('../middlewares/errorHandler');
const expectError = require('./helpers/expectError');

// 每個測試開的伺服器都記下來，afterEach 統一關閉；
// 就算測試中途失敗，伺服器也一定會被關掉，Jest 才不會卡住無法結束
const servers = [];

function createTestServer(max) {
  const pending = [];
  const waiters = [];
  const app = express();

  app.post('/job', concurrencyLimit(max), (req, res) => {
    // 先不回應，把「完成這個工作」的函式存起來，由測試決定什麼時候完成；
    // closed 讓測試可以等到「連線真的關閉」
    const closed = new Promise((resolve) => res.on('close', resolve));
    pending.push({ finish: () => res.status(201).json({ ok: true }), closed });

    // 通知正在等待的測試：又有一個請求進到 handler 了
    waiters
      .filter((waiter) => pending.length >= waiter.count)
      .forEach((waiter) => waiter.resolve());
  });
  app.use(errorHandler);

  // 事件驅動的等待：請求「真的」進到 handler 才繼續，不靠猜時間或跑固定次數的迴圈。
  // 萬一永遠等不到，交給 Jest 的 testTimeout 判定失敗
  function waitForPending(count) {
    return new Promise((resolve) => {
      if (pending.length >= count) {
        return resolve();
      }
      waiters.push({ count, resolve });
    });
  }

  const server = app.listen(0);
  servers.push(server);
  return { server, pending, waitForPending };
}

afterEach(() => {
  servers.forEach((server) => {
    server.closeAllConnections();
    server.close();
  });
  servers.length = 0;
});

describe('concurrencyLimit middleware', () => {
  it('超過同時上限的請求應回傳 503', async () => {
    const { server, pending, waitForPending } = createTestServer(2);

    const job1 = request(server).post('/job').then((res) => res);
    const job2 = request(server).post('/job').then((res) => res);
    await waitForPending(2);

    const job3 = await request(server).post('/job');
    expectError(job3, 503, '目前轉檔人數較多，請稍後再試');

    pending.forEach((job) => job.finish());
    expect((await job1).status).toBe(201);
    expect((await job2).status).toBe(201);
  });

  it('前面的請求完成後，名額應被釋放', async () => {
    const { server, pending, waitForPending } = createTestServer(1);

    const job1 = request(server).post('/job').then((res) => res);
    await waitForPending(1);
    pending[0].finish();
    await job1;

    const job2 = request(server).post('/job').then((res) => res);
    await waitForPending(2);
    pending[1].finish();
    expect((await job2).status).toBe(201);
  });

  it('使用者中途斷線時，名額也應被釋放', async () => {
    const { server, pending, waitForPending } = createTestServer(1);
    const { port } = server.address();

    // 用原生 http 發請求，等它進到 handler 後直接斷線
    const req = http.request({ port, method: 'POST', path: '/job' });
    req.on('error', () => {});
    req.end();
    await waitForPending(1);
    req.destroy();
    await pending[0].closed;

    const job2 = request(server).post('/job').then((res) => res);
    await waitForPending(2);
    pending[1].finish();
    expect((await job2).status).toBe(201);
  });
});
