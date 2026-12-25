import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import {
  createAdminWarehouse,
  getAdminWarehouses,
  getAdminWilayas,
  updateAdminWarehouse,
  updateAdminWilaya,
} from '@/api/admin';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { cn } from '@/lib/cn';
import type { Region, Warehouse, WarehouseType, Wilaya } from '@/api/types';

export function AdminWarehousesPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const isAr = i18n.language.toLowerCase().startsWith('ar');

  const [tab, setTab] = useState<'warehouses' | 'wilayas'>('warehouses');
  const [modalOpen, setModalOpen] = useState(false);
  const [editWh, setEditWh] = useState<Warehouse | null>(null);
  const [wCode, setWCode] = useState('');
  const [wNameFr, setWNameFr] = useState('');
  const [wNameAr, setWNameAr] = useState('');
  const [wType, setWType] = useState<WarehouseType>('LOCAL_WILAYA');
  const [wRegion, setWRegion] = useState<Region>('NORTH');
  const [wWilaya, setWWilaya] = useState('16');
  const [wParent, setWParent] = useState('');
  const [wAddress, setWAddress] = useState('');

  const warehousesQuery = useQuery({
    queryKey: queryKeys.adminWarehouses(),
    queryFn: getAdminWarehouses,
  });

  const wilayasQuery = useQuery({
    queryKey: queryKeys.adminWilayas,
    queryFn: getAdminWilayas,
  });

  const rdcs = useMemo(
    () => (warehousesQuery.data ?? []).filter((w) => w.type === 'REGIONAL_DC' && w.is_active),
    [warehousesQuery.data],
  );

  const saveWarehouseMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: wCode.trim().toUpperCase(),
        name_fr: wNameFr.trim(),
        name_ar: wNameAr.trim(),
        type: wType,
        region: wRegion,
        wilaya_code: wType === 'LOCAL_WILAYA' ? Number(wWilaya) : null,
        parent_rdc_id: wType === 'LOCAL_WILAYA' ? wParent || null : null,
        address: wAddress.trim(),
        latitude: editWh?.latitude ?? '36.7538',
        longitude: editWh?.longitude ?? '3.0588',
      };
      return editWh ? updateAdminWarehouse(editWh.id, payload) : createAdminWarehouse(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminWarehouses() });
      pushToast({ tone: 'success', title: t('admin.warehouseSaved') });
      setModalOpen(false);
      setEditWh(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const toggleWhMutation = useMutation({
    mutationFn: (w: Warehouse) => updateAdminWarehouse(w.id, { is_active: !w.is_active }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminWarehouses() });
      pushToast({ tone: 'success', title: t('admin.warehouseSaved') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const toggleWilayaMutation = useMutation({
    mutationFn: (w: Wilaya) => updateAdminWilaya(w.code, { is_served: !w.is_served }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminWilayas });
      await queryClient.invalidateQueries({ queryKey: queryKeys.wilayas });
      pushToast({ tone: 'success', title: t('admin.wilayaUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const whColumns = useMemo<ColumnDef<Warehouse, unknown>[]>(
    () => [
      {
        id: 'code',
        header: t('admin.code'),
        accessorKey: 'code',
        cell: ({ getValue }) => (
          <span className="font-sora text-xs font-bold text-olive">
            <Ltr>{String(getValue())}</Ltr>
          </span>
        ),
      },
      {
        id: 'name',
        header: t('admin.tabWarehouses'),
        accessorKey: 'name_fr',
        cell: ({ row }) => (isAr ? row.original.name_ar : row.original.name_fr),
      },
      { id: 'type', header: t('admin.type'), accessorKey: 'type' },
      { id: 'region', header: t('admin.region'), accessorKey: 'region' },
      {
        id: 'wilaya',
        header: t('admin.wilaya'),
        accessorFn: (row) => row.wilaya_code ?? '—',
        cell: ({ row }) => row.original.wilaya_code ?? '—',
      },
      {
        id: 'parent',
        header: t('admin.parentRdc'),
        accessorFn: (row) =>
          warehousesQuery.data?.find((warehouse) => warehouse.id === row.parent_rdc_id)?.code ??
          '—',
        cell: ({ row }) => {
          const parent = warehousesQuery.data?.find(
            (warehouse) => warehouse.id === row.original.parent_rdc_id,
          );
          return parent ? `${parent.code} — ${isAr ? parent.name_ar : parent.name_fr}` : '—';
        },
      },
      {
        id: 'status',
        header: t('admin.colStatus'),
        accessorFn: (row) => (row.is_active ? 'active' : 'inactive'),
        cell: ({ row }) => (
          <span
            className={cn(
              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
              row.original.is_active
                ? 'border-green/30 bg-green/15'
                : 'border-terracotta/30 bg-terracotta/12',
            )}
          >
            {row.original.is_active ? t('admin.active') : t('admin.inactive')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('admin.colActions'),
        enableSorting: false,
        cell: ({ row }) => {
          const w = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditWh(w);
                  setWCode(w.code);
                  setWNameFr(w.name_fr);
                  setWNameAr(w.name_ar);
                  setWType(w.type);
                  setWRegion(w.region);
                  setWWilaya(String(w.wilaya_code ?? 16));
                  setWParent(w.parent_rdc_id ?? '');
                  setWAddress(w.address);
                  setModalOpen(true);
                }}
              >
                {t('admin.edit')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                loading={toggleWhMutation.isPending && toggleWhMutation.variables?.id === w.id}
                onClick={() => toggleWhMutation.mutate(w)}
              >
                {w.is_active ? t('admin.deactivate') : t('admin.activate')}
              </Button>
            </div>
          );
        },
      },
    ],
    [isAr, t, toggleWhMutation, warehousesQuery.data],
  );

  const wilayaColumns = useMemo<ColumnDef<Wilaya, unknown>[]>(
    () => [
      {
        id: 'code',
        header: t('admin.code'),
        accessorKey: 'code',
        cell: ({ getValue }) => <Ltr>{String(getValue())}</Ltr>,
      },
      { id: 'name_fr', header: t('admin.nameFr'), accessorKey: 'name_fr' },
      { id: 'name_ar', header: t('admin.nameAr'), accessorKey: 'name_ar' },
      { id: 'region', header: t('admin.region'), accessorKey: 'region' },
      {
        id: 'is_served',
        header: t('admin.colStatus'),
        accessorKey: 'is_served',
        cell: ({ row }) => (
          <span
            className={cn(
              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
              row.original.is_served
                ? 'border-green/30 bg-green/15'
                : 'border-amber/35 bg-amber/15',
            )}
          >
            {row.original.is_served ? t('admin.served') : t('admin.notServed')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('admin.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant={row.original.is_served ? 'secondary' : 'primary'}
            size="sm"
            loading={
              toggleWilayaMutation.isPending &&
              toggleWilayaMutation.variables?.code === row.original.code
            }
            onClick={() => toggleWilayaMutation.mutate(row.original)}
          >
            {row.original.is_served ? t('admin.deactivate') : t('admin.activate')}
          </Button>
        ),
      },
    ],
    [t, toggleWilayaMutation],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('admin.warehousesTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('admin.warehousesSubtitle')}</p>
        </div>

        <div className="flex items-center gap-1 rounded-btn border border-olive/10 bg-white p-1 shadow-rest">
          {(['warehouses', 'wilayas'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn(
                'rounded-btn px-3.5 py-1.5 text-xs font-semibold transition',
                tab === k
                  ? 'bg-olive text-cream shadow-rest'
                  : 'text-charcoal/75 hover:text-charcoal',
              )}
            >
              {k === 'warehouses' ? t('admin.tabWarehouses') : t('admin.tabWilayas')}
            </button>
          ))}
        </div>
      </div>

      {tab === 'warehouses' && warehousesQuery.isError && (
        <ErrorBanner
          message={translateApiError(warehousesQuery.error)}
          onRetry={() => void warehousesQuery.refetch()}
        />
      )}
      {tab === 'wilayas' && wilayasQuery.isError && (
        <ErrorBanner
          message={translateApiError(wilayasQuery.error)}
          onRetry={() => void wilayasQuery.refetch()}
        />
      )}

      {tab === 'warehouses' ? (
        <>
          <div className="flex justify-end">
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" strokeWidth={2} />}
              onClick={() => {
                setEditWh(null);
                setWCode('');
                setWNameFr('');
                setWNameAr('');
                setWType('LOCAL_WILAYA');
                setWRegion('NORTH');
                setWWilaya('16');
                setWParent(rdcs[0]?.id ?? '');
                setWAddress('');
                setModalOpen(true);
              }}
            >
              {t('admin.addWarehouse')}
            </Button>
          </div>
          <DataTable
            data={warehousesQuery.data ?? []}
            columns={whColumns}
            loading={warehousesQuery.isLoading}
          />
        </>
      ) : (
        <DataTable
          data={wilayasQuery.data ?? []}
          columns={wilayaColumns}
          loading={wilayasQuery.isLoading}
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editWh ? t('admin.editWarehouse') : t('admin.addWarehouse')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={saveWarehouseMutation.isPending}
              onClick={() => saveWarehouseMutation.mutate()}
            >
              {t('admin.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('admin.code')}</label>
              <input
                type="text"
                dir="ltr"
                value={wCode}
                onChange={(e) => setWCode(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('admin.type')}</label>
              <select
                value={wType}
                onChange={(e) => setWType(e.target.value as WarehouseType)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                <option value="LOCAL_WILAYA">LOCAL_WILAYA</option>
                <option value="REGIONAL_DC">REGIONAL_DC</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('admin.nameFr')}</label>
              <input
                type="text"
                value={wNameFr}
                onChange={(e) => setWNameFr(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('admin.nameAr')}</label>
              <input
                type="text"
                dir="rtl"
                value={wNameAr}
                onChange={(e) => setWNameAr(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('admin.region')}</label>
              <select
                value={wRegion}
                onChange={(e) => setWRegion(e.target.value as Region)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                <option value="NORTH">NORTH</option>
                <option value="EAST">EAST</option>
                <option value="WEST">WEST</option>
                <option value="SOUTH">SOUTH</option>
              </select>
            </div>
            {wType === 'LOCAL_WILAYA' && (
              <div>
                <label className="block text-xs font-semibold">{t('admin.wilaya')}</label>
                <input
                  type="number"
                  min={1}
                  max={58}
                  value={wWilaya}
                  onChange={(e) => setWWilaya(e.target.value)}
                  className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>
          {wType === 'LOCAL_WILAYA' && (
            <div>
              <label className="block text-xs font-semibold">{t('admin.parentRdc')}</label>
              <select
                value={wParent}
                onChange={(e) => setWParent(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                <option value="">{t('admin.noWarehouse')}</option>
                {rdcs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name_fr}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold">{t('admin.address')}</label>
            <input
              type="text"
              value={wAddress}
              onChange={(e) => setWAddress(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
