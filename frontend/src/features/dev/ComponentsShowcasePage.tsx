import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeft, Globe, Package, ShoppingBag, Truck } from 'lucide-react';
import { AntiGaspiBadge, OriginBadge, UnitChip } from '@/components/ui/Badges';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { KpiCard } from '@/components/ui/KpiCard';
import { Ltr } from '@/components/ui/Ltr';
import { ConfirmTypedDialog, Modal } from '@/components/ui/Modal';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { StatusPill, type StatusPillValue } from '@/components/ui/StatusPill';
import { useToastStore } from '@/components/ui/toastStore';
import { formatDzd, type SupportedLang } from '@/lib/format';

interface DemoRow {
  sku: string;
  name: string;
  price: string;
  status: StatusPillValue;
}

const DEMO_ROWS: DemoRow[] = [
  { sku: 'TOM-001', name: 'Tomates grappes de Biskra', price: '72.00', status: 'AVAILABLE' },
  { sku: 'FIG-001', name: 'Figues sèches de Béni Maouche', price: '950.00', status: 'LOW_STOCK' },
  { sku: 'JBN-001', name: 'Jben traditionnel aux herbes', price: '320.00', status: 'COMING_SOON' },
  { sku: 'FRA-001', name: 'Fraises de Jijel', price: '480.00', status: 'OUT_OF_STOCK' },
];

const ALL_STATUSES: StatusPillValue[] = [
  'PENDING',
  'REQUESTED',
  'CONFIRMED',
  'APPROVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'IN_TRANSIT',
  'DELIVERED',
  'RECEIVED',
  'AVAILABLE',
  'LOW_STOCK',
  'COMING_SOON',
  'REJECTED',
  'CANCELLED',
  'OUT_OF_STOCK',
  'UNAVAILABLE',
];

export function ComponentsShowcasePage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const pushToast = useToastStore((s) => s.push);

  const [unitQty, setUnitQty] = useState('2');
  const [weightQty, setWeightQty] = useState('0.500');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [typedOpen, setTypedOpen] = useState(false);
  const [forceOffline, setForceOffline] = useState(false);

  const columns: ColumnDef<DemoRow, unknown>[] = [
    {
      accessorKey: 'sku',
      header: 'SKU',
      cell: ({ row }) => (
        <span className="font-sora text-xs font-semibold">
          <Ltr>{row.original.sku}</Ltr>
        </span>
      ),
    },
    { accessorKey: 'name', header: lang === 'ar' ? 'المنتج' : 'Produit' },
    {
      accessorKey: 'price',
      header: lang === 'ar' ? 'السعر' : 'Prix',
      cell: ({ row }) => (
        <span className="font-sora font-semibold">
          <Ltr>{formatDzd(row.original.price, lang)}</Ltr>
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: lang === 'ar' ? 'الحالة' : 'Statut',
      cell: ({ row }) => <StatusPill status={row.original.status} />,
    },
  ];

  return (
    <div className="min-h-screen bg-cream pb-16">
      <OfflineBanner forceOffline={forceOffline} pendingCount={2} />

      <header className="sticky top-0 z-20 border-b border-olive/10 bg-white/95 shadow-sticky backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-btn border border-olive/15 bg-white text-olive hover:bg-cream"
              aria-label={t('common.back')}
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </Link>
            <h1 className="font-sora text-lg font-bold text-charcoal">
              <Ltr>/dev/components</Ltr>
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setForceOffline((v) => !v)}>
              {forceOffline ? 'Online' : 'Simulate Offline'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Globe className="h-4 w-4" strokeWidth={1.75} />}
              onClick={() => void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr')}
            >
              {lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}
            </Button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-page space-y-6 px-4 py-6 md:px-6"
      >
        {/* Buttons */}
        <section className="surface-card p-6">
          <h2 className="text-lg font-bold text-charcoal">Buttons</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="primary" loading>
              Loading
            </Button>
            <Button variant="primary" success>
              Success
            </Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
          </div>
        </section>

        {/* StatusPill */}
        <section className="surface-card p-6">
          <h2 className="text-lg font-bold text-charcoal">StatusPill (Single Mapping)</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {ALL_STATUSES.map((s) => (
              <StatusPill key={s} status={s} />
            ))}
            <StatusPill status="READY" context="delivery" />
          </div>
        </section>

        {/* Badges & QuantityStepper */}
        <section className="surface-card p-6">
          <h2 className="text-lg font-bold text-charcoal">Badges & QuantityStepper</h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <OriginBadge wilayaName="Biskra" wilayaCode={7} />
            <UnitChip unitType="UNIT" />
            <UnitChip unitType="WEIGHT_KG" />
            <AntiGaspiBadge discountPct="40" basePriceDzd="120.00" />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <QuantityStepper
              value={unitQty}
              onChange={setUnitQty}
              unitType="UNIT"
              qtyStep="1"
              minOrderQty="1"
              maxQty="10"
            />
            <QuantityStepper
              value={weightQty}
              onChange={setWeightQty}
              unitType="WEIGHT_KG"
              qtyStep="0.250"
              minOrderQty="0.500"
              maxQty="5.000"
            />
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Commandes actives"
            value={<Ltr>1 842</Ltr>}
            subtitle="+12% ce mois"
            icon={<ShoppingBag className="h-5 w-5" strokeWidth={1.75} />}
            tone="olive"
          />
          <KpiCard
            label="Livrées aujourd'hui"
            value={<Ltr>214</Ltr>}
            icon={<Package className="h-5 w-5" strokeWidth={1.75} />}
            tone="green"
          />
          <KpiCard
            label="En transit"
            value={<Ltr>37</Ltr>}
            icon={<Truck className="h-5 w-5" strokeWidth={1.75} />}
            tone="blueslate"
          />
          <KpiCard
            label="Valeur stock"
            value={<Ltr>{formatDzd('148600000', lang)}</Ltr>}
            icon={<ShoppingBag className="h-5 w-5" strokeWidth={1.75} />}
            tone="amber"
          />
        </section>

        {/* DataTable */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-charcoal">DataTable (TanStack Table v8)</h2>
          <DataTable
            data={DEMO_ROWS}
            columns={columns}
            page={1}
            pageSize={10}
            total={DEMO_ROWS.length}
            onPageChange={() => undefined}
          />
        </section>

        {/* Overlays & Toasts */}
        <section className="surface-card p-6">
          <h2 className="text-lg font-bold text-charcoal">Drawer, Modal, ConfirmTyped & Toast</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setDrawerOpen(true)}>
              Open Drawer
            </Button>
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Modal
            </Button>
            <Button variant="destructive" onClick={() => setTypedOpen(true)}>
              Open Typed Confirm
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                pushToast({
                  tone: 'error',
                  title: t('errors.INSUFFICIENT_STOCK'),
                  requestId: 'req-9f4a21c0',
                })
              }
            >
              Trigger Error Toast
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                pushToast({
                  tone: 'success',
                  title: 'Commande ZDN-000124 enregistrée',
                })
              }
            >
              Trigger Success Toast
            </Button>
          </div>
        </section>

        {/* Feedback States */}
        <div className="grid gap-6 lg:grid-cols-2">
          <ErrorBanner
            message={t('errors.INSUFFICIENT_STOCK')}
            requestId="req-42ab7c19"
            onRetry={() => pushToast({ tone: 'info', title: 'Retry triggered' })}
          />
          <EmptyState
            title="Aucun produit trouvé"
            description="Essayez de modifier vos filtres ou de choisir une autre wilaya."
            action={<Button variant="secondary">Réinitialiser</Button>}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </main>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Détail transfert TRF-000012"
        subtitle="RDC Nord → Entrepôt Alger"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              {t('common.back')}
            </Button>
            <Button variant="primary" onClick={() => setDrawerOpen(false)}>
              Valider
            </Button>
          </div>
        }
      >
        <p className="text-sm text-charcoal/80">
          En mode AR (RTL), ce tiroir s'ouvre automatiquement depuis la gauche.
        </p>
      </Drawer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Modale standard"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Fermer
            </Button>
          </div>
        }
      >
        <p className="text-sm text-charcoal/80">Contenu de modale accessible avec fermeture Esc.</p>
      </Modal>

      <ConfirmTypedDialog
        open={typedOpen}
        onClose={() => setTypedOpen(false)}
        onConfirm={() => {
          setTypedOpen(false);
          pushToast({ tone: 'warning', title: 'Override confirmé' });
        }}
        title="Transfert d'urgence (Override)"
        description="Tapez OVERRIDE pour confirmer le transfert immédiat sans file d'approbation."
        requiredWord="OVERRIDE"
        confirmLabel="Confirmer"
        cancelLabel="Annuler"
      />
    </div>
  );
}
