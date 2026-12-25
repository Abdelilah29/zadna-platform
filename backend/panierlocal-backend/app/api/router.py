from fastapi import APIRouter

from app.api.routes import (
    addresses,
    admin,
    auth,
    cart,
    catalog,
    delivery,
    inventory,
    notifications,
    orders,
    supplier,
    supply_requests,
    transfers,
    warehouse,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(catalog.router)
api_router.include_router(cart.router)
api_router.include_router(addresses.router)
api_router.include_router(orders.router)
api_router.include_router(supplier.router)
api_router.include_router(warehouse.router)
api_router.include_router(inventory.router)
api_router.include_router(supply_requests.router)
api_router.include_router(transfers.router)
api_router.include_router(delivery.router)
api_router.include_router(notifications.router)
api_router.include_router(admin.router)
