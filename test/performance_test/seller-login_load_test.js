import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const EMAIL = __ENV.EMAIL || 'shop@example.com';
const PASSWORD = __ENV.PASSWORD || 'secret';

export const options = {
    stages: [
        { duration: '20s', target: 20 },  // warm up
        { duration: '20s', target: 100 }, // ramp to 100 concurrent users
        { duration: '1m', target: 100 },  // hold at 100
        { duration: '20s', target: 0 },   // ramp down
    ],
    thresholds: {
        http_req_failed: ['rate<0.01'],     // under 1% errors
        http_req_duration: ['p(95)<1000'],  // login is slower than reads (password hashing)
        checks: ['rate>0.99'],
    },
};

const params = {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'POST /api/dispatch seller.login' },
};

export function setup() {
    // Fail fast if a single login doesn't work, so we don't run a meaningless test
    const res = http.post(
        `${BASE_URL}/api/dispatch`,
        JSON.stringify({
            service_name: 'seller',
            service_method: 'login',
            service_data: { email: EMAIL, password: PASSWORD },
        }),
        params
    );
    if (res.status !== 200) {
        throw new Error(`Setup login failed: status=${res.status} body=${res.body}`);
    }
    console.log(`Setup login OK. Response sample: ${String(res.body).slice(0, 200)}`);
}

export default function () {
    const payload = JSON.stringify({
        service_name: 'seller',
        service_method: 'login',
        service_data: { email: EMAIL, password: PASSWORD },
    });

    const res = http.post(`${BASE_URL}/api/dispatch`, payload, params);

    const ok = check(res, {
        'status is 200': (r) => r.status === 200,
        'response time < 1s': (r) => r.timings.duration < 1000,
        'response has token': (r) => {
            try {
                return /token/i.test(JSON.stringify(r.json()));
            } catch (e) {
                return false;
            }
        },
    });

    if (!ok && __ITER < 5) {
        console.log(`status=${res.status} body=${res.body}`);
    }

    sleep(1);
}