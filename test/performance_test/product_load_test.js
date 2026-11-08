import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export const options = {
    stages: [
        { duration: '10s', target: 100 }, // warm up
        { duration: '30s', target: 500 }, // ramp to 500 concurrent users
        { duration: '10s', target: 100 },
        { duration: '10s', target: 0 },   // ramp down
    ],
    thresholds: {
        http_req_failed: ['rate<0.01'],    // under 1% errors
        http_req_duration: ['p(95)<500'],  // 95% of requests under 500ms
    },
};

const params = {
    headers: { 'Content-Type': 'application/json' },
    // groups metrics by service/method since every call hits the same URL
    tags: { name: 'POST /api/dispatch product.list' },
};

export default function () {
    const payload = JSON.stringify({
        service_name: 'product',
        service_method: 'list',
        service_data: {
            page: Math.floor(Math.random() * 10) + 1, // vary pages to avoid cache-only hits
            page_size: 10,
        },
    });

    const res = http.post(`${BASE_URL}/api/dispatch`, payload, params);

    check(res, {
        'status is 200': (r) => r.status === 200,
        'response time < 500ms': (r) => r.timings.duration < 500,
        'body is not empty': (r) => r.body && r.body.length > 0,
    });

    sleep(1);
}