import React, { useState } from 'react';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  Edit,
  Tag,
  DollarSign,
  Layers,
  FileSpreadsheet,
  Printer,
  UserCheck,
  ShoppingCart,
  Boxes,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { InventoryItem, InventoryTransaction, Student, Staff } from '../../../types/portal';

export const InventoryPage: React.FC = () => {
  const { db, showToast, saveInventoryItem, deleteInventoryItem, recordInventoryTransaction } = usePortal() as any;

  const [activeTab, setActiveTab] = useState<'catalog' | 'transactions'>('catalog');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Modals state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Books & Stationery' as InventoryItem['category'],
    sku: '',
    unitPrice: 1000,
    quantity: 10,
    minStockLevel: 5,
    location: 'Store Room A',
    supplier: '',
  });

  // Issue/Sell modal state
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [selectedItemForIssue, setSelectedItemForIssue] = useState<InventoryItem | null>(null);
  const [issueData, setIssueData] = useState({
    type: 'Issue to Student' as InventoryTransaction['type'],
    quantity: 1,
    recipientId: '',
    recipientName: '',
    notes: '',
  });

  // Restock modal state
  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [selectedItemForRestock, setSelectedItemForRestock] = useState<InventoryItem | null>(null);
  const [restockQty, setRestockQty] = useState(10);
  const [restockNotes, setRestockNotes] = useState('');

  const items: InventoryItem[] = db.inventory || [];
  const transactions: InventoryTransaction[] = db.inventoryTransactions || [];

  // Metrics
  const totalItemsCount = items.length;
  const totalUnits = items.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0);
  const lowStockCount = items.filter((i) => (Number(i.quantity) || 0) <= (Number(i.minStockLevel) || 5)).length;
  const totalValue = items.reduce((acc, i) => acc + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0);

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.location.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category: 'Books & Stationery',
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      unitPrice: 1000,
      quantity: 10,
      minStockLevel: 5,
      location: 'Store Room A',
      supplier: '',
    });
    setItemModalOpen(true);
  };

  const handleOpenEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      sku: item.sku,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      minStockLevel: item.minStockLevel,
      location: item.location,
      supplier: item.supplier || '',
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast('Item name is required', 'error');
      return;
    }

    const item: InventoryItem = {
      id: editingItem ? editingItem.id : `inv-${Date.now()}`,
      name: formData.name.trim(),
      category: formData.category,
      sku: formData.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
      unitPrice: Number(formData.unitPrice) || 0,
      quantity: Number(formData.quantity) || 0,
      minStockLevel: Number(formData.minStockLevel) || 5,
      location: formData.location.trim() || 'General Store',
      supplier: formData.supplier.trim(),
      updatedAt: new Date().toISOString(),
    };

    saveInventoryItem(item);
    setItemModalOpen(false);
    showToast(editingItem ? 'Inventory item updated successfully' : 'New inventory item added');
  };

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForIssue) return;
    const qty = Number(issueData.quantity) || 0;
    if (qty <= 0) {
      showToast('Please enter a valid quantity', 'error');
      return;
    }
    if (qty > selectedItemForIssue.quantity) {
      showToast(`Cannot issue ${qty}. Only ${selectedItemForIssue.quantity} left in stock.`, 'error');
      return;
    }

    let recipientName = issueData.recipientName;
    if (issueData.type === 'Issue to Student') {
      const stu = db.students.find((s: Student) => s.id === issueData.recipientId);
      if (stu) recipientName = `${stu.lastName} ${stu.firstName} (${stu.serialNumber})`;
    } else if (issueData.type === 'Issue to Staff') {
      const stf = db.staff.find((s: Staff) => s.id === issueData.recipientId);
      if (stf) recipientName = `${stf.fullName} (${stf.staffCode})`;
    }

    const transaction: InventoryTransaction = {
      id: `tx-${Date.now()}`,
      itemId: selectedItemForIssue.id,
      itemName: selectedItemForIssue.name,
      type: issueData.type,
      quantity: qty,
      unitPrice: selectedItemForIssue.unitPrice,
      totalAmount: qty * selectedItemForIssue.unitPrice,
      recipientName: recipientName || 'General Recipient',
      recipientId: issueData.recipientId,
      notes: issueData.notes,
      date: new Date().toISOString(),
      issuedBy: 'ADMINISTRATOR',
    };

    recordInventoryTransaction(transaction);
    setIssueModalOpen(false);
    showToast(`Successfully recorded ${issueData.type.toLowerCase()}`);
  };

  const handleRestockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForRestock) return;
    const qty = Number(restockQty) || 0;
    if (qty <= 0) {
      showToast('Enter valid restock quantity', 'error');
      return;
    }

    const transaction: InventoryTransaction = {
      id: `tx-${Date.now()}`,
      itemId: selectedItemForRestock.id,
      itemName: selectedItemForRestock.name,
      type: 'Restock',
      quantity: qty,
      unitPrice: selectedItemForRestock.unitPrice,
      totalAmount: qty * selectedItemForRestock.unitPrice,
      notes: restockNotes || 'Inventory restocked',
      date: new Date().toISOString(),
      issuedBy: 'ADMINISTRATOR',
    };

    recordInventoryTransaction(transaction);
    setRestockModalOpen(false);
    showToast(`Restocked ${qty} units of ${selectedItemForRestock.name}`);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-teal-600 font-semibold text-xs uppercase tracking-wider">
            <Boxes className="h-4 w-4" />
            School Assets &amp; Store Room
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Inventory &amp; Store Management
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Track textbooks, stationery, uniforms, lab equipment, and issue items to students &amp; staff.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add New Item
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Catalog Items</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Package className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900">{totalItemsCount}</p>
          <p className="mt-1 text-xs text-slate-400">Unique product lines</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total Stock Units</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Layers className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900">{totalUnits}</p>
          <p className="mt-1 text-xs text-slate-400">Items available in store</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Low Stock Alerts</span>
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${lowStockCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <p className={`mt-3 font-display text-2xl font-bold ${lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>{lowStockCount}</p>
          <p className="mt-1 text-xs text-slate-400">Items at or below min level</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total Inventory Value</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <DollarSign className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900">₦{totalValue.toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-400">Estimated stock valuation</p>
        </div>
      </div>

      {/* Tabs and Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 px-6 py-4 gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'catalog'
                  ? 'bg-teal-50 text-teal-700 border border-teal-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Inventory Catalog ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transactions')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'transactions'
                  ? 'bg-teal-50 text-teal-700 border border-teal-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Issuance &amp; Sales History ({transactions.length})
            </button>
          </div>

          {activeTab === 'catalog' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search item or SKU..."
                  className="rounded-xl border border-slate-200 pl-9 pr-4 py-2 text-xs focus:border-teal-500 focus:outline-none w-48 sm:w-64"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="ALL">All Categories</option>
                <option value="Books & Stationery">Books &amp; Stationery</option>
                <option value="Uniforms & Apparel">Uniforms &amp; Apparel</option>
                <option value="Science Lab & Equipment">Science Lab &amp; Equipment</option>
                <option value="Sports Gear">Sports Gear</option>
                <option value="General Supplies">General Supplies</option>
              </select>
            </div>
          )}
        </div>

        {/* Catalog Tab Content */}
        {activeTab === 'catalog' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Item Details</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">SKU / Code</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-center">In Stock</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No inventory items found matching your filter.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isLow = item.quantity <= item.minStockLevel;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{item.name}</p>
                          {item.supplier && <p className="text-[11px] text-slate-400">Supplier: {item.supplier}</p>}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                            <Tag className="h-3 w-3 text-slate-400" />
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{item.sku}</td>
                        <td className="py-3 px-4 text-slate-600">{item.location}</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900">
                          ₦{Number(item.unitPrice).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`font-mono font-bold text-sm ${isLow ? 'text-rose-600' : 'text-slate-800'}`}>
                            {item.quantity}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              In Stock
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedItemForIssue(item);
                                setIssueData({
                                  type: 'Issue to Student',
                                  quantity: 1,
                                  recipientId: '',
                                  recipientName: '',
                                  notes: '',
                                });
                                setIssueModalOpen(true);
                              }}
                              title="Issue or Sell Item"
                              className="rounded-lg bg-teal-50 p-1.5 text-teal-700 hover:bg-teal-100 transition-colors cursor-pointer"
                            >
                              <ShoppingCart className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedItemForRestock(item);
                                setRestockQty(10);
                                setRestockNotes('');
                                setRestockModalOpen(true);
                              }}
                              title="Restock Item"
                              className="rounded-lg bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              title="Edit Item"
                              className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Are you sure you want to delete ${item.name}?`)) {
                                  deleteInventoryItem(item.id);
                                  showToast('Item removed from inventory', 'info');
                                }
                              }}
                              title="Delete Item"
                              className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Transactions Tab Content */}
        {activeTab === 'transactions' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4">Action Type</th>
                  <th className="py-3 px-4 text-center">Qty</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-right">Total Amount</th>
                  <th className="py-3 px-4">Recipient / Notes</th>
                  <th className="py-3 px-4">Issued By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No stock transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  transactions.slice().reverse().map((tx) => {
                    const isRestock = tx.type === 'Restock';
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-slate-500 font-mono">
                          {new Date(tx.date).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{tx.itemName}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              isRestock
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isRestock ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800">
                          {isRestock ? `+${tx.quantity}` : `-${tx.quantity}`}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-700">
                          ₦{Number(tx.unitPrice).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          ₦{Number(tx.totalAmount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {tx.recipientName || tx.notes || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-medium">{tx.issuedBy}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {editingItem ? 'Edit Inventory Item' : 'Add New Inventory Item'}
            </h2>
            <form onSubmit={handleSaveItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Mathematics Textbook"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    <option value="Books & Stationery">Books &amp; Stationery</option>
                    <option value="Uniforms & Apparel">Uniforms &amp; Apparel</option>
                    <option value="Science Lab & Equipment">Science Lab &amp; Equipment</option>
                    <option value="Sports Gear">Sports Gear</option>
                    <option value="General Supplies">General Supplies</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU / Code</label>
                  <input
                    type="text"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    placeholder="e.g. BK-MATH-01"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price (₦)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.unitPrice}
                    onChange={(e) => setFormData({ ...formData, unitPrice: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Min Level</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.minStockLevel}
                    onChange={(e) => setFormData({ ...formData, minStockLevel: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Store Location</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="e.g. Store Room A"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier / Vendor</label>
                  <input
                    type="text"
                    value={formData.supplier}
                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                    placeholder="e.g. Longman Publishers"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0D9488] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] cursor-pointer"
                >
                  {editingItem ? 'Save Changes' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue / Sell Modal */}
      {issueModalOpen && selectedItemForIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Issue or Sell Item
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Item: <strong className="text-slate-800">{selectedItemForIssue.name}</strong> (Available: {selectedItemForIssue.quantity})
            </p>

            <form onSubmit={handleIssueSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Type</label>
                <select
                  value={issueData.type}
                  onChange={(e) => setIssueData({ ...issueData, type: e.target.value as any })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                >
                  <option value="Issue to Student">Issue to Student</option>
                  <option value="Issue to Staff">Issue to Staff</option>
                  <option value="Direct Sale">Direct Sale (Cash/Transfer)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity to Issue / Sell</label>
                <input
                  type="number"
                  min="1"
                  max={selectedItemForIssue.quantity}
                  value={issueData.quantity}
                  onChange={(e) => setIssueData({ ...issueData, quantity: Number(e.target.value) })}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              {issueData.type === 'Issue to Student' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Student</label>
                  <select
                    value={issueData.recipientId}
                    onChange={(e) => setIssueData({ ...issueData, recipientId: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    <option value="">-- Choose Student --</option>
                    {db.students.map((s: Student) => (
                      <option key={s.id} value={s.id}>
                        {s.lastName} {s.firstName} ({s.serialNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {issueData.type === 'Issue to Staff' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Staff</label>
                  <select
                    value={issueData.recipientId}
                    onChange={(e) => setIssueData({ ...issueData, recipientId: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    <option value="">-- Choose Staff Member --</option>
                    {db.staff.map((st: Staff) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.staffCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {issueData.type === 'Direct Sale' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Customer / Buyer Name</label>
                  <input
                    type="text"
                    value={issueData.recipientName}
                    onChange={(e) => setIssueData({ ...issueData, recipientName: e.target.value })}
                    placeholder="e.g. Parent / Visitor Name"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={issueData.notes}
                  onChange={(e) => setIssueData({ ...issueData, notes: e.target.value })}
                  placeholder="e.g. Paid via bank transfer"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIssueModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0D9488] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] cursor-pointer"
                >
                  Confirm Issuance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockModalOpen && selectedItemForRestock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Restock Item
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Item: <strong className="text-slate-800">{selectedItemForRestock.name}</strong>
            </p>

            <form onSubmit={handleRestockSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity to Add</label>
                <input
                  type="number"
                  min="1"
                  value={restockQty}
                  onChange={(e) => setRestockQty(Number(e.target.value))}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Restock Notes / Vendor Invoice</label>
                <input
                  type="text"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  placeholder="e.g. Invoice #4892 from supplier"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRestockModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 cursor-pointer"
                >
                  Restock Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
