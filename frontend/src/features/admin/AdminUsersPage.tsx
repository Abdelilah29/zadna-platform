import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Search, Users } from 'lucide-react';
import { createAdminUser, getAdminUsers, getAdminWarehouses, updateAdminUser } from '@/api/admin';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { cn } from '@/lib/cn';
import type { User, UserRole, Warehouse } from '@/api/types';

const ROLES: UserRole[] = [
  'CUSTOMER',
  'SUPPLIER',
  'LOCAL_MGR',
  'REGIONAL_MGR',
  'DELIVERY_AGENT',
  'ADMIN',
];

const STAFF_ROLES: Array<
  Extract<UserRole, 'LOCAL_MGR' | 'REGIONAL_MGR' | 'DELIVERY_AGENT' | 'ADMIN'>
> = ['LOCAL_MGR', 'REGIONAL_MGR', 'DELIVERY_AGENT', 'ADMIN'];

function assignableWarehouses(
  warehouses: Warehouse[],
  role: UserRole,
  currentWarehouseId?: string,
): Warehouse[] {
  const expectedType =
    role === 'REGIONAL_MGR'
      ? 'REGIONAL_DC'
      : role === 'LOCAL_MGR' || role === 'DELIVERY_AGENT'
        ? 'LOCAL_WILAYA'
        : null;
  return warehouses.filter(
    (warehouse) =>
      (!expectedType || warehouse.type === expectedType) &&
      (warehouse.is_active || warehouse.id === currentWarehouseId),
  );
}

export function AdminUsersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editWarehouseId, setEditWarehouseId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] =
    useState<Extract<UserRole, 'LOCAL_MGR' | 'REGIONAL_MGR' | 'DELIVERY_AGENT' | 'ADMIN'>>(
      'LOCAL_MGR',
    );
  const [warehouseId, setWarehouseId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.adminUsers({
      role: roleFilter || undefined,
      is_active: activeFilter === '' ? undefined : activeFilter === 'true',
      q: search.trim() || undefined,
      page,
      page_size: 20,
    }),
    queryFn: () =>
      getAdminUsers({
        role: roleFilter || undefined,
        is_active: activeFilter === '' ? undefined : activeFilter === 'true',
        q: search.trim() || undefined,
        page,
        page_size: 20,
      }),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.adminWarehouses(),
    queryFn: getAdminWarehouses,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createAdminUser({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
        assigned_warehouse_id: warehouseId || null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      pushToast({ tone: 'success', title: t('admin.userCreated') });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setWarehouseId('');
      setFormError(null);
    },
    onError: (err) => {
      const msg = translateApiError(err);
      setFormError(msg);
      pushToast({
        tone: 'error',
        title: msg,
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (input: { id: string; is_active: boolean }) =>
      updateAdminUser(input.id, { is_active: input.is_active }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      pushToast({ tone: 'success', title: t('admin.userUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: () =>
      updateAdminUser(editUser!.id, {
        full_name: editFullName.trim(),
        phone: editPhone.trim(),
        ...(editUser!.role !== 'CUSTOMER' && editUser!.role !== 'SUPPLIER'
          ? { assigned_warehouse_id: editWarehouseId || null }
          : {}),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      pushToast({ tone: 'success', title: t('admin.userUpdated') });
      setEditUser(null);
      setEditError(null);
    },
    onError: (err) => {
      const msg = translateApiError(err);
      setEditError(msg);
      pushToast({
        tone: 'error',
        title: msg,
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const openEditUser = useCallback((user: User) => {
    setEditUser(user);
    setEditFullName(user.full_name);
    setEditPhone(user.phone);
    setEditWarehouseId(user.assigned_warehouse?.id ?? '');
    setEditError(null);
  }, []);

  const columns = useMemo<ColumnDef<User, unknown>[]>(
    () => [
      {
        id: 'user',
        header: t('admin.colUser'),
        accessorKey: 'full_name',
        cell: ({ row }) => (
          <div className="min-w-[180px]">
            <p className="text-sm font-semibold text-charcoal">{row.original.full_name}</p>
            <p className="text-xs text-charcoal/65">
              <Ltr>{row.original.email}</Ltr> · <Ltr>{row.original.phone}</Ltr>
            </p>
          </div>
        ),
      },
      {
        id: 'role',
        header: t('admin.colRole'),
        accessorKey: 'role',
        cell: ({ row }) => (
          <span className="inline-flex rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-olive">
            <Ltr>{row.original.role}</Ltr>
          </span>
        ),
      },
      {
        id: 'warehouse',
        header: t('admin.colWarehouse'),
        accessorFn: (row) => row.assigned_warehouse?.name_fr ?? '—',
        cell: ({ row }) => (
          <span className="text-xs text-charcoal/80">
            {row.original.assigned_warehouse
              ? `${row.original.assigned_warehouse.code} — ${row.original.assigned_warehouse.name_fr}`
              : '—'}
          </span>
        ),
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
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />}
              onClick={() => openEditUser(row.original)}
            >
              {t('admin.edit')}
            </Button>
            <Button
              variant={row.original.is_active ? 'secondary' : 'primary'}
              size="sm"
              loading={
                toggleActiveMutation.isPending &&
                toggleActiveMutation.variables?.id === row.original.id
              }
              onClick={() =>
                toggleActiveMutation.mutate({
                  id: row.original.id,
                  is_active: !row.original.is_active,
                })
              }
            >
              {row.original.is_active ? t('admin.deactivate') : t('admin.activate')}
            </Button>
          </div>
        ),
      },
    ],
    [openEditUser, t, toggleActiveMutation],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('admin.usersTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('admin.usersSubtitle')}</p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" strokeWidth={2} />}
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
        >
          {t('admin.createStaff')}
        </Button>
      </div>

      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t('admin.searchUsers')}
            className="block w-full rounded-btn border border-olive/20 bg-white py-2 ps-9 pe-3 text-sm"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as '' | UserRole);
            setPage(1);
          }}
          className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('admin.allRoles')}</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value as '' | 'true' | 'false');
            setPage(1);
          }}
          aria-label={t('admin.filterStatus')}
          className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('admin.allStatuses')}</option>
          <option value="true">{t('admin.active')}</option>
          <option value="false">{t('admin.inactive')}</option>
        </select>
      </div>

      {usersQuery.isError && (
        <ErrorBanner
          message={translateApiError(usersQuery.error)}
          onRetry={() => void usersQuery.refetch()}
        />
      )}

      <DataTable
        data={usersQuery.data?.items ?? []}
        columns={columns}
        loading={usersQuery.isLoading}
        page={page}
        pageSize={20}
        total={usersQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            icon={<Users className="h-6 w-6" strokeWidth={1.75} />}
            title={t('admin.usersTitle')}
            description={t('admin.usersSubtitle')}
          />
        }
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('admin.createStaff')}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => {
                if (
                  !fullName.trim() ||
                  !email.trim() ||
                  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
                  !phone.trim() ||
                  !password
                ) {
                  setFormError(t('admin.requiredFields'));
                  return;
                }
                createMutation.mutate();
              }}
            >
              {t('admin.create')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          {warehousesQuery.isError && (
            <ErrorBanner message={translateApiError(warehousesQuery.error)} />
          )}
          <div>
            <label className="block text-xs font-semibold">{t('admin.formFullName')}</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('admin.formEmail')}</label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('admin.formPhone')}</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('admin.formPassword')}</label>
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('admin.formRole')}</label>
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value as typeof role);
                  setWarehouseId('');
                }}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.formWarehouse')}</label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              <option value="">{t('admin.noWarehouse')}</option>
              {assignableWarehouses(warehousesQuery.data ?? [], role).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name_fr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={t('admin.editUser')}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditUser(null)}>
              {t('admin.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={updateUserMutation.isPending}
              onClick={() => {
                if (!editFullName.trim() || !editPhone.trim()) {
                  setEditError(t('admin.requiredFields'));
                  return;
                }
                updateUserMutation.mutate();
              }}
            >
              {t('admin.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {editError && <ErrorBanner message={editError} />}
          {warehousesQuery.isError && (
            <ErrorBanner message={translateApiError(warehousesQuery.error)} />
          )}
          <div>
            <label className="block text-xs font-semibold">{t('admin.formFullName')}</label>
            <input
              type="text"
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.formPhone')}</label>
            <input
              type="tel"
              dir="ltr"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          {editUser && editUser.role !== 'CUSTOMER' && editUser.role !== 'SUPPLIER' && (
            <div>
              <label className="block text-xs font-semibold">{t('admin.formWarehouse')}</label>
              <select
                value={editWarehouseId}
                onChange={(e) => setEditWarehouseId(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                <option value="">{t('admin.noWarehouse')}</option>
                {assignableWarehouses(
                  warehousesQuery.data ?? [],
                  editUser.role,
                  editUser.assigned_warehouse?.id,
                ).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name_fr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
