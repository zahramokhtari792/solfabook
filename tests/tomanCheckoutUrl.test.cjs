const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const source = readFileSync(require.resolve('../services/tomanPayments.js'), 'utf8');
const validator = source.match(/export const isTomanCheckoutUrl = [\s\S]*?;/)[0]
    .replace('export const ', 'globalThis.');
const context = vm.createContext({});
vm.runInContext(validator, context);
const valid = context.isTomanCheckoutUrl;
const order = '12345678-1234-1234-1234-123456789012';
const url = `https://solfa-book.com/payments/toman/${order}?expires=1800000000&signature=${'a'.repeat(64)}`;

test('accepts the canonical signed checkout page', () => {
    assert.equal(valid(url), true);
});

test('rejects direct gateways, other hosts and malformed checkout links', () => {
    for (const bad of [null, {}, '',
        url.replace('https:', 'http:'),
        url.replace('solfa-book.com', 'solfabook.com'),
        url.replace('solfa-book.com', 'solfa-book.com.evil.test'),
        url.replace('/payments/toman/', '/other/'),
        url.replace(order, 'invalid'),
        url.split('?')[0], url + '&redirect=https://evil.test',
        `https://payment.zarinpal.com/pg/StartPay/A${'1'.repeat(35)}`,
        `https://sandbox.zarinpal.com/pg/StartPay/S${'1'.repeat(35)}`,
    ]) assert.equal(valid(bad), false, String(bad));
});
