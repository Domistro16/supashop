import { useState, useEffect } from 'react';
import { useNavigate } from '@/lib/react-router-compat';
import api, { Customer } from '../../lib/api';
import { formatCurrency, formatTimeAgo } from '../../utils/formatters';
import { toast } from 'react-hot-toast';

interface CustomerListProps {
  onSelectCustomer?: (customer: Customer) => void;
  compact?: boolean;
}

export default function CustomerList({ onSelectCustomer, compact = false }: CustomerListProps) {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    loadCustomers();
  }, [search, sortBy, sortOrder]);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const data = await api.customers.getAll({
        search: search || undefined,
        sortBy,
        sortOrder,
      });
      setCustomers(data.customers);
    } catch (error) {
      console.error('Load customers error:', error);
      toast.error('Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this customer?')) {
      return;
    }

    try {
      await api.customers.delete(id);
      toast.success('Customer deleted successfully');
      loadCustomers();
    } catch (error) {
      console.error('Delete customer error:', error);
      toast.error('Failed to delete customer');
    }
  };

  const getTierBadgeColor = (tier: string) => {
    switch (tier) {
      case 'platinum':
        return 'bg-purple-100 text-purple-800';
      case 'gold':
        return 'bg-yellow-100 text-yellow-800';
      case 'silver':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-orange-100 text-orange-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search customers by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90 focus:ring-2 focus:ring-blue-500"
          >
            <option value="createdAt">Date Added</option>
            <option value="name">Name</option>
            <option value="totalSpent">Total Spent</option>
            <option value="visitCount">Visit Count</option>
            <option value="lastVisit">Last Visit</option>
          </select>
          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            {sortOrder === 'asc' ? '↑' : '↓'}
          </button>
        </div>
      </div>

      {/* Customers Table */}
      {customers.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-white/[0.03] rounded-lg border border-gray-200 dark:border-gray-800">
          <p className="text-gray-500 dark:text-gray-400">No customers found</p>
          {!compact && (
            <button
              onClick={() => navigate('/customers/new')}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Add First Customer
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-white/[0.03] rounded-lg border border-gray-200 dark:border-gray-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Customer
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Contact
                  </th>
                    {!compact && (
                      <>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Account Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Total Purchased
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Orders
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Last Activity
                        </th>
                      </>
                    )}
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-white/[0.03] divide-y divide-gray-200 dark:divide-gray-800">
                  {customers.map((customer) => {
                    const balance = Number((customer as any).outstandingBalance || 0);
                    const unpaidCount = Number((customer as any).unpaidOrdersCount || 0);
                    return (
                      <tr
                        key={customer.id}
                        className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
                        onClick={() =>
                          onSelectCustomer
                            ? onSelectCustomer(customer)
                            : navigate(`/customers/${customer.id}`)
                        }
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="flex-shrink-0 h-10 w-10">
                              <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                                <span className="text-blue-600 dark:text-blue-300 font-medium">
                                  {customer.name.charAt(0).toUpperCase()}
                                </span>
                              </div>
                            </div>
                            <div className="ml-4">
                              <div className="text-sm font-medium text-gray-900 dark:text-white/90">{customer.name}</div>
                              {customer.tags.length > 0 && (
                                <div className="flex gap-1 mt-1">
                                  {customer.tags.slice(0, 2).map((tag, idx) => (
                                    <span
                                      key={idx}
                                      className="text-xs px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900 dark:text-white/90">{customer.phone || '-'}</div>
                          <div className="text-sm text-gray-500 dark:text-gray-400">{customer.email || '-'}</div>
                        </td>
                        {!compact && (
                          <>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {balance > 0.01 ? (
                                <div>
                                  <span className="inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25">
                                    Owing {formatCurrency(balance)}
                                  </span>
                                  {unpaidCount > 0 && (
                                    <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                                      {unpaidCount} unpaid invoice{unpaidCount === 1 ? '' : 's'}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                                  All Clear
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white/90">
                              {formatCurrency(customer.totalSpent)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white/90">
                              {customer._count?.sales ?? customer.visitCount}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                              {customer.lastVisit ? formatTimeAgo(customer.lastVisit) : 'Never'}
                            </td>
                          </>
                        )}
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex justify-end gap-2.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/customers/${customer.id}`);
                              }}
                              className="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 font-semibold"
                            >
                              Portfolio
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/customers/${customer.id}?tab=statement`);
                              }}
                              className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300"
                            >
                              Statement
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/customers/${customer.id}/edit`);
                              }}
                              className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                            >
                              Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(customer.id);
                              }}
                              className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
      )}
    </div>
  );
}
