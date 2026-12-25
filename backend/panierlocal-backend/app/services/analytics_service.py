from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.pricing import format_money
from app.models.enums import AlertType, OrderStatus
from app.models.inventory import Alert
from app.models.orders import Order, OrderItem
from app.schemas.logistics import AdminAnalyticsOut, AnalyticsTopProduct


def get_admin_analytics(
    db: Session, date_from: date | None = None, date_to: date | None = None
) -> AdminAnalyticsOut:
    """Aggregates for the admin dashboard. Period defaults to the last 30 days."""
    today = datetime.now(UTC).date()
    start_day = date_from or (date_to or today) - timedelta(days=30)
    end_day = date_to or today
    start = datetime.combine(start_day, datetime.min.time(), tzinfo=UTC)
    end = datetime.combine(end_day + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
    in_period = (Order.created_at >= start, Order.created_at < end)

    status_counts = dict(
        db.execute(
            select(Order.status, func.count()).where(*in_period).group_by(Order.status)
        ).all()
    )
    orders_by_status = {st.value: status_counts.get(st, 0) for st in OrderStatus}

    revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_dzd), Decimal("0.00"))).where(
            Order.status == OrderStatus.DELIVERED, *in_period
        )
    ) or Decimal("0.00")

    antigaspi_disc = db.scalar(
        select(func.coalesce(func.sum(Order.discount_total_dzd), Decimal("0.00"))).where(
            Order.status == OrderStatus.DELIVERED, *in_period
        )
    ) or Decimal("0.00")

    top_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name_fr,
            func.sum(OrderItem.quantity).label("qty"),
        )
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.status != OrderStatus.CANCELLED, *in_period)
        .group_by(OrderItem.product_id, OrderItem.product_name_fr)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(5)
    ).all()

    top_products = [
        AnalyticsTopProduct(
            product_id=row.product_id,
            name_fr=row.product_name_fr,
            quantity=f"{row.qty:.3f}",
        )
        for row in top_rows
    ]

    low_stock_alerts = (
        db.scalar(
            select(func.count())
            .select_from(Alert)
            .where(
                Alert.is_resolved.is_(False),
                Alert.alert_type.in_([AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK]),
            )
        )
        or 0
    )

    return AdminAnalyticsOut(
        orders_by_status=orders_by_status,
        revenue_dzd=format_money(revenue),
        antigaspi_discount_total_dzd=format_money(antigaspi_disc),
        top_products=top_products,
        low_stock_open_alerts=low_stock_alerts,
    )
