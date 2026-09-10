import asyncio
from app.models.database import User, DeliveryPartner

async def main():
    print('--- BEFORE ---')
    print('Users total:', await User.find_all().count())
    print('Delivery Partners total:', await DeliveryPartner.find_all().count())

    print()
    print('All users:')
    users = await User.find_all().to_list()
    for u in users:
        print(f'  {u.email} | {u.username} | role={u.role} | super_admin={u.is_super_admin}')

    print()
    print('All delivery partners:')
    partners = await DeliveryPartner.find_all().to_list()
    for p in partners:
        print(f'  {p.name} | {p.email}')

asyncio.run(main())