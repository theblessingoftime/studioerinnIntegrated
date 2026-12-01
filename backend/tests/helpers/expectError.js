// 統一檢查錯誤回應的格式：{ status: 'failed', message }
// 抽成 helper：錯誤格式從 { error } 改成 { status, message } 時，只改了這一個地方
// 用 toEqual 比對整個物件，確保沒有多出 data、stack 之類的欄位
function expectError(res, statusCode, message) {
  expect(res.status).toBe(statusCode);
  expect(res.body).toEqual({ status: 'failed', message });
}

module.exports = expectError;
