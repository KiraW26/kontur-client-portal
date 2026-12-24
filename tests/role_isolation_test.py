"""Check both client roles and the operator using a fresh temporary database."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import check_access

def main():
    fixture = check_access.PortalTest
    fixture.setUpClass()
    try:
        case = fixture()
        case.setUp()
        status, data, _ = case.call('/api/requests', {
            'title': 'Дизайн презентации',
            'body': 'Подготовить десять слайдов для вымышленной студии.'
        }, case.b)
        case.assertEqual(status, 201)
        created = data['id']
        case.assertEqual(created, 3)
        for role, cookie, expected in (
            ('client-a', case.a, {1}),
            ('client-b', case.b, {2, created}),
            ('operator', case.operator, {1, 2, created}),
        ):
            status, data, _ = case.call('/api/requests', cookie=cookie)
            case.assertEqual(status, 200)
            case.assertEqual({r['id'] for r in data['requests']}, expected)
            print(f'PASS {role}: {sorted(expected)}')
            for rid in (1, 2, created):
                result, _, _ = case.call(f'/api/requests/{rid}', cookie=cookie)
                case.assertEqual(result, 200 if rid in expected else 404)
        print('PASS direct request access for all 3 roles')
        print('PASS role isolation: 3 requests with separate owners')
    finally:
        fixture.tearDownClass()

if __name__ == '__main__':
    main()
