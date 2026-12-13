#!/usr/bin/env node
/* Send a message to every registered Marnah account.
   Usage:
     npm run broadcast -- "عنوان الرسالة" "نص الرسالة"
   Requires ADMIN_KEY in the environment (or .env loaded by the server).
*/
const port = process.env.PORT || 4173;
const key = process.env.ADMIN_KEY || '';

async function main() {
  if (!key) {
    console.error('ADMIN_KEY غير مضبوط. أضفه إلى .env ثم أعد تشغيل الخادم.');
    process.exit(1);
  }
  const [subject, ...parts] = process.argv.slice(2);
  const body = parts.join(' ').trim();
  if (!subject || !body) {
    console.error('الاستخدام: npm run broadcast -- "عنوان الرسالة" "نص الرسالة"');
    process.exit(1);
  }
  const response = await fetch(`http://127.0.0.1:${port}/api/admin/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': key },
    body: JSON.stringify({ subject, body }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(result.error || `HTTP ${response.status}`);
    process.exit(1);
  }
  console.log(JSON.stringify(result, null, 2));
}

main().catch(error => {
  console.error(error.message || error);
  process.exit(1);
});
