import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Edit,
  FileSpreadsheet,
  Landmark,
  Layers,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import {
  ExpenseCategory,
  FeeCategory,
  FeePaymentRecord,
  FeeStructureItem,
  PaymentMethod,
  SchoolExpenseRecord,
  TermName,
} from '../../../types/portal';
import { exportRowsToCsv, getStudentFullName } from '../../../utils/examEngine';

type FinanceTab = 'overview' | 'ledger' | 'payments' | 'structures' | 'expenses';

const FEE_CATEGORIES: FeeCategory[] = [
  'Tuition',
  'Books & Stationery',
  'Uniform',
  'Exam Fee',
  'Development Levy',
  'Transport',
  'Other',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Staff Salaries',
  'Utilities & Power',
  'Maintenance & Repairs',
  'Supplies & Purchases',
  'Exam & Printing',
  'Events & Welfare',
  'Other',
];

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank Transfer', 'POS / Card', 'Cheque'];
const TERMS: TermName[] = ['1st Term', '2nd Term', '3rd Term'];

function formatNaira(amount: number): string {
  return `₦${Math.round(Number(amount) || 0).toLocaleString()}`;
}

export const FinancePage: React.FC = () => {
  const {
    db,
    session,
    showToast,
    saveFeeStructure,
    deleteFeeStructure,
    recordFeePayment,
    deleteFeePayment,
    saveExpense,
    deleteExpense,
  } = usePortal();

  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [selectedSession, setSelectedSession] = useState<string>(activeSession);
  const [selectedTerm, setSelectedTerm] = useState<TermName | 'ALL'>(activeTerm);

  // Filters
  const [ledgerClassFilter, setLedgerClassFilter] = useState<string>('ALL');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<'ALL' | 'Cleared' | 'Part Paid' | 'Unpaid'>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentClassFilter, setPaymentClassFilter] = useState('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('ALL');

  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCatFilter, setExpenseCatFilter] = useState<string>('ALL');

  // Fee Structure Modal
  const [structureModalOpen, setStructureModalOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<FeeStructureItem | null>(null);
  const [structureForm, setStructureForm] = useState<{
    title: string;
    category: FeeCategory;
    amount: number;
    classId: string;
    session: string;
    term: TermName | 'ALL';
    compulsory: boolean;
  }>({
    title: '',
    category: 'Tuition',
    amount: 25000,
    classId: 'ALL',
    session: activeSession,
    term: activeTerm,
    compulsory: true,
  });

  // Record Fee Payment Modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState<{
    studentId: string;
    feeItemId: string;
    title: string;
    category: FeeCategory;
    amountPaid: number;
    paymentMethod: PaymentMethod;
    session: string;
    term: TermName;
    reference: string;
    notes: string;
    date: string;
  }>({
    studentId: '',
    feeItemId: 'CUSTOM',
    title: 'School Fees',
    category: 'Tuition',
    amountPaid: 0,
    paymentMethod: 'Bank Transfer',
    session: activeSession,
    term: activeTerm,
    reference: '',
    notes: '',
    date: new Date().toISOString().slice(0, 10),
  });

  // Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<SchoolExpenseRecord | null>(null);
  const [expenseForm, setExpenseForm] = useState<{
    title: string;
    category: ExpenseCategory;
    amount: number;
    vendorOrPayee: string;
    paymentMethod: PaymentMethod;
    reference: string;
    notes: string;
    date: string;
  }>({
    title: '',
    category: 'Supplies & Purchases',
    amount: 5000,
    vendorOrPayee: '',
    paymentMethod: 'Bank Transfer',
    reference: '',
    notes: '',
    date: new Date().toISOString().slice(0, 10),
  });

  // Receipt Preview Modal
  const [receiptPayment, setReceiptPayment] = useState<FeePaymentRecord | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'structure' | 'payment' | 'expense';
    id: string;
    label: string;
  } | null>(null);

  const feeStructures = db.feeStructures || [];
  const feePayments = db.feePayments || [];
  const expenses = db.expenses || [];
  const inventoryTransactions = db.inventoryTransactions || [];

  const classMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of db.classes) map.set(c.id, c.name);
    return map;
  }, [db.classes]);

  const activeStudents = useMemo(
    () => db.students.filter((s) => s.mode === 'Active'),
    [db.students]
  );

  // Store income & restock spend derived from inventory transactions
  const storeMetrics = useMemo(() => {
    let paidSalesTotal = 0;
    let paidSalesCount = 0;
    let pendingSalesTotal = 0;
    let restockTotal = 0;
    let restockCount = 0;

    for (const tx of inventoryTransactions) {
      const amt = Number(tx.totalAmount) || 0;
      if (tx.type === 'Restock') {
        restockTotal += amt;
        restockCount += 1;
      } else if (tx.type === 'Direct Sale' || tx.type === 'Issue to Student') {
        // Backward compatibility: Direct Sales default to Paid unless explicitly marked Pending/Complimentary
        const status = tx.paymentStatus || (tx.type === 'Direct Sale' ? 'Paid' : 'Complimentary');
        if (status === 'Paid') {
          paidSalesTotal += amt;
          paidSalesCount += 1;
        } else if (status === 'Pending') {
          pendingSalesTotal += amt;
        }
      }
    }

    return {
      paidSalesTotal,
      paidSalesCount,
      pendingSalesTotal,
      restockTotal,
      restockCount,
    };
  }, [inventoryTransactions]);

  // Helper to compute billed fees for a student in selectedSession / selectedTerm
  const getStructuresForStudent = (classId: string, sess: string, termFilter: TermName | 'ALL') => {
    return feeStructures.filter((f) => {
      if (f.session !== sess) return false;
      if (f.classId !== 'ALL' && f.classId !== classId) return false;
      if (termFilter !== 'ALL' && f.term !== 'ALL' && f.term !== termFilter) return false;
      return true;
    });
  };

  const studentLedgerRows = useMemo(() => {
    return activeStudents.map((stu) => {
      const applicableStructures = getStructuresForStudent(stu.classId, selectedSession, selectedTerm);
      const totalBilled = applicableStructures.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

      const matchingPayments = feePayments.filter((p) => {
        if (p.studentId !== stu.id) return false;
        if (p.session !== selectedSession) return false;
        if (selectedTerm !== 'ALL' && p.term !== selectedTerm) return false;
        return true;
      });

      const totalPaid = matchingPayments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
      const balance = Math.max(0, totalBilled - totalPaid);
      const overpayment = totalPaid > totalBilled && totalBilled > 0 ? totalPaid - totalBilled : 0;

      let status: 'Cleared' | 'Part Paid' | 'Unpaid' = 'Unpaid';
      if (totalBilled === 0) {
        status = totalPaid > 0 ? 'Cleared' : 'Unpaid';
      } else if (totalPaid >= totalBilled) {
        status = 'Cleared';
      } else if (totalPaid > 0) {
        status = 'Part Paid';
      } else {
        status = 'Unpaid';
      }

      return {
        student: stu,
        fullName: getStudentFullName(stu),
        className: classMap.get(stu.classId) || 'Unassigned',
        totalBilled,
        totalPaid,
        balance,
        overpayment,
        paymentCount: matchingPayments.length,
        status,
      };
    });
  }, [activeStudents, feeStructures, feePayments, selectedSession, selectedTerm, classMap]);

  const filteredLedgerRows = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return studentLedgerRows.filter((row) => {
      if (ledgerClassFilter !== 'ALL' && row.student.classId !== ledgerClassFilter) return false;
      if (ledgerStatusFilter !== 'ALL' && row.status !== ledgerStatusFilter) return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.student.serialNumber.toLowerCase().includes(q) ||
        row.className.toLowerCase().includes(q)
      );
    });
  }, [studentLedgerRows, ledgerClassFilter, ledgerStatusFilter, ledgerSearch]);

  // Period-filtered fee payments
  const periodFeePayments = useMemo(() => {
    return feePayments.filter((p) => {
      if (p.session !== selectedSession) return false;
      if (selectedTerm !== 'ALL' && p.term !== selectedTerm) return false;
      return true;
    });
  }, [feePayments, selectedSession, selectedTerm]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return periodFeePayments.filter((p) => {
      if (paymentClassFilter !== 'ALL' && p.classId !== paymentClassFilter) return false;
      if (paymentMethodFilter !== 'ALL' && p.paymentMethod !== paymentMethodFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.receiptNo.toLowerCase().includes(q) ||
        p.studentSerial.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q)
      );
    });
  }, [periodFeePayments, paymentClassFilter, paymentMethodFilter, paymentSearch]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (expenseCatFilter !== 'ALL' && exp.category !== expenseCatFilter) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.vendorOrPayee.toLowerCase().includes(q) ||
        (exp.reference || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, expenseCatFilter, expenseSearch]);

  // Overview Financial Summary
  const overviewStats = useMemo(() => {
    const feesCollectedPeriod = periodFeePayments.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    const totalBilledPeriod = studentLedgerRows.reduce((s, r) => s + r.totalBilled, 0);
    const outstandingFeesPeriod = studentLedgerRows.reduce((s, r) => s + r.balance, 0);
    const collectionRate =
      totalBilledPeriod > 0 ? Math.min(100, Math.round((feesCollectedPeriod / totalBilledPeriod) * 100)) : 0;

    const allTimeFees = feePayments.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    const allTimeDirectExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const totalRevenueAll = allTimeFees + storeMetrics.paidSalesTotal;
    const totalOutflowAll = allTimeDirectExpenses + storeMetrics.restockTotal;
    const netCashBalance = totalRevenueAll - totalOutflowAll;

    const methodTotals: Record<PaymentMethod, number> = {
      Cash: 0,
      'Bank Transfer': 0,
      'POS / Card': 0,
      Cheque: 0,
    };
    for (const p of periodFeePayments) {
      methodTotals[p.paymentMethod] = (methodTotals[p.paymentMethod] || 0) + (Number(p.amountPaid) || 0);
    }

    const clearedCount = studentLedgerRows.filter((r) => r.status === 'Cleared').length;
    const partPaidCount = studentLedgerRows.filter((r) => r.status === 'Part Paid').length;
    const unpaidCount = studentLedgerRows.filter((r) => r.status === 'Unpaid').length;

    return {
      feesCollectedPeriod,
      totalBilledPeriod,
      outstandingFeesPeriod,
      collectionRate,
      allTimeFees,
      allTimeDirectExpenses,
      totalRevenueAll,
      totalOutflowAll,
      netCashBalance,
      methodTotals,
      clearedCount,
      partPaidCount,
      unpaidCount,
    };
  }, [periodFeePayments, studentLedgerRows, feePayments, expenses, storeMetrics]);

  // Unified recent activity feed
  const recentActivity = useMemo(() => {
    const entries: {
      id: string;
      date: string;
      kind: 'Fee Payment' | 'Store Sale' | 'Expense' | 'Store Restock';
      title: string;
      subtitle: string;
      amount: number;
      isInflow: boolean;
    }[] = [];

    for (const p of feePayments.slice(0, 20)) {
      entries.push({
        id: `pay-${p.id}`,
        date: p.date,
        kind: 'Fee Payment',
        title: `${p.studentName} · ${p.title}`,
        subtitle: `${p.receiptNo} · ${p.paymentMethod}`,
        amount: Number(p.amountPaid) || 0,
        isInflow: true,
      });
    }

    for (const tx of inventoryTransactions.slice(0, 20)) {
      if (tx.type === 'Restock') {
        entries.push({
          id: `inv-${tx.id}`,
          date: tx.date,
          kind: 'Store Restock',
          title: `Restock: ${tx.itemName} (×${tx.quantity})`,
          subtitle: tx.notes || 'Inventory Restock',
          amount: Number(tx.totalAmount) || 0,
          isInflow: false,
        });
      } else if (
        (tx.type === 'Direct Sale' || tx.type === 'Issue to Student') &&
        (tx.paymentStatus === 'Paid' || (!tx.paymentStatus && tx.type === 'Direct Sale'))
      ) {
        entries.push({
          id: `inv-${tx.id}`,
          date: tx.date,
          kind: 'Store Sale',
          title: `Store: ${tx.itemName} (×${tx.quantity})`,
          subtitle: `${tx.recipientName || tx.type} · ${tx.paymentMethod || 'Cash'}`,
          amount: Number(tx.totalAmount) || 0,
          isInflow: true,
        });
      }
    }

    for (const exp of expenses.slice(0, 20)) {
      entries.push({
        id: `exp-${exp.id}`,
        date: exp.date,
        kind: 'Expense',
        title: exp.title,
        subtitle: `${exp.category} · ${exp.vendorOrPayee || 'School Disbursement'}`,
        amount: Number(exp.amount) || 0,
        isInflow: false,
      });
    }

    return entries
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 12);
  }, [feePayments, inventoryTransactions, expenses]);

  // Handlers
  const openAddStructure = () => {
    setEditingStructure(null);
    setStructureForm({
      title: '',
      category: 'Tuition',
      amount: 25000,
      classId: 'ALL',
      session: selectedSession,
      term: selectedTerm,
      compulsory: true,
    });
    setStructureModalOpen(true);
  };

  const openEditStructure = (item: FeeStructureItem) => {
    setEditingStructure(item);
    setStructureForm({
      title: item.title,
      category: item.category,
      amount: item.amount,
      classId: item.classId,
      session: item.session,
      term: item.term,
      compulsory: item.compulsory,
    });
    setStructureModalOpen(true);
  };

  const handleSaveStructure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!structureForm.title.trim()) {
      showToast('Fee title is required', 'error');
      return;
    }
    if ((Number(structureForm.amount) || 0) <= 0) {
      showToast('Enter a valid fee amount greater than zero', 'error');
      return;
    }
    const item: FeeStructureItem = {
      id: editingStructure ? editingStructure.id : `fee-${Date.now()}`,
      title: structureForm.title.trim(),
      category: structureForm.category,
      amount: Number(structureForm.amount) || 0,
      classId: structureForm.classId,
      session: structureForm.session,
      term: structureForm.term,
      compulsory: structureForm.compulsory,
      createdAt: editingStructure ? editingStructure.createdAt : new Date().toISOString(),
    };
    saveFeeStructure(item);
    setStructureModalOpen(false);
    showToast(editingStructure ? 'Fee structure updated' : 'Fee structure added');
  };

  const openRecordPayment = (prefillStudentId?: string, suggestedAmount?: number) => {
    const firstStu = prefillStudentId
      ? activeStudents.find((s) => s.id === prefillStudentId)
      : activeStudents[0];
    const studentId = firstStu?.id || '';
    const applicable = firstStu
      ? getStructuresForStudent(firstStu.classId, selectedSession, selectedTerm === 'ALL' ? activeTerm : selectedTerm)
      : [];
    const defaultFee = applicable[0];
    setPaymentForm({
      studentId,
      feeItemId: defaultFee ? defaultFee.id : 'CUSTOM',
      title: defaultFee ? defaultFee.title : 'School Tuition Fee',
      category: defaultFee ? defaultFee.category : 'Tuition',
      amountPaid:
        typeof suggestedAmount === 'number' && suggestedAmount > 0
          ? suggestedAmount
          : defaultFee
            ? defaultFee.amount
            : 25000,
      paymentMethod: 'Bank Transfer',
      session: selectedSession,
      term: selectedTerm === 'ALL' ? activeTerm : selectedTerm,
      reference: '',
      notes: '',
      date: new Date().toISOString().slice(0, 10),
    });
    setPaymentModalOpen(true);
  };

  const handlePaymentStudentChange = (studentId: string) => {
    const stu = activeStudents.find((s) => s.id === studentId);
    const ledger = studentLedgerRows.find((r) => r.student.id === studentId);
    const applicable = stu
      ? getStructuresForStudent(stu.classId, paymentForm.session, paymentForm.term)
      : [];
    const firstFee = applicable[0];
    setPaymentForm((prev) => ({
      ...prev,
      studentId,
      feeItemId: firstFee ? firstFee.id : 'CUSTOM',
      title: firstFee ? firstFee.title : prev.title,
      category: firstFee ? firstFee.category : prev.category,
      amountPaid:
        ledger && ledger.balance > 0
          ? ledger.balance
          : firstFee
            ? firstFee.amount
            : prev.amountPaid,
    }));
  };

  const handleFeeTemplateChange = (feeId: string) => {
    if (feeId === 'CUSTOM') {
      setPaymentForm((prev) => ({ ...prev, feeItemId: 'CUSTOM' }));
      return;
    }
    const found = feeStructures.find((f) => f.id === feeId);
    if (found) {
      setPaymentForm((prev) => ({
        ...prev,
        feeItemId: found.id,
        title: found.title,
        category: found.category,
        amountPaid: found.amount,
      }));
    }
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = db.students.find((s) => s.id === paymentForm.studentId);
    if (!stu) {
      showToast('Please select a student', 'error');
      return;
    }
    const amt = Number(paymentForm.amountPaid) || 0;
    if (amt <= 0) {
      showToast('Amount paid must be greater than zero', 'error');
      return;
    }
    if (!paymentForm.title.trim()) {
      showToast('Payment title is required', 'error');
      return;
    }

    const receiptSuffix = String(feePayments.length + 101).padStart(4, '0');
    const receiptNo = `REC-${new Date().getFullYear().toString().slice(-2)}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}-${receiptSuffix}`;

    const payment: FeePaymentRecord = {
      id: `fpay-${Date.now()}`,
      receiptNo,
      studentId: stu.id,
      studentName: getStudentFullName(stu),
      studentSerial: stu.serialNumber,
      classId: stu.classId,
      className: classMap.get(stu.classId) || 'Class',
      session: paymentForm.session,
      term: paymentForm.term,
      title: paymentForm.title.trim(),
      category: paymentForm.category,
      amountPaid: amt,
      paymentMethod: paymentForm.paymentMethod,
      reference: paymentForm.reference.trim(),
      notes: paymentForm.notes.trim(),
      date: paymentForm.date ? new Date(`${paymentForm.date}T12:00:00`).toISOString() : new Date().toISOString(),
      recordedBy: session?.displayName || 'ADMINISTRATOR',
    };

    recordFeePayment(payment);
    setPaymentModalOpen(false);
    setReceiptPayment(payment);
    showToast(`Payment recorded (${receiptNo})`);
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpenseForm({
      title: '',
      category: 'Supplies & Purchases',
      amount: 5000,
      vendorOrPayee: '',
      paymentMethod: 'Bank Transfer',
      reference: '',
      notes: '',
      date: new Date().toISOString().slice(0, 10),
    });
    setExpenseModalOpen(true);
  };

  const openEditExpense = (exp: SchoolExpenseRecord) => {
    setEditingExpense(exp);
    setExpenseForm({
      title: exp.title,
      category: exp.category,
      amount: exp.amount,
      vendorOrPayee: exp.vendorOrPayee,
      paymentMethod: exp.paymentMethod,
      reference: exp.reference || '',
      notes: exp.notes || '',
      date: exp.date.slice(0, 10),
    });
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.title.trim()) {
      showToast('Expense description is required', 'error');
      return;
    }
    if ((Number(expenseForm.amount) || 0) <= 0) {
      showToast('Expense amount must be greater than zero', 'error');
      return;
    }

    const record: SchoolExpenseRecord = {
      id: editingExpense ? editingExpense.id : `exp-${Date.now()}`,
      title: expenseForm.title.trim(),
      category: expenseForm.category,
      amount: Number(expenseForm.amount) || 0,
      vendorOrPayee: expenseForm.vendorOrPayee.trim() || 'School Vendor',
      paymentMethod: expenseForm.paymentMethod,
      reference: expenseForm.reference.trim(),
      notes: expenseForm.notes.trim(),
      date: expenseForm.date ? new Date(`${expenseForm.date}T12:00:00`).toISOString() : new Date().toISOString(),
      recordedBy: session?.displayName || 'ADMINISTRATOR',
    };

    saveExpense(record);
    setExpenseModalOpen(false);
    showToast(editingExpense ? 'Expense updated' : 'Expense recorded');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'structure') {
      deleteFeeStructure(deleteTarget.id);
      showToast('Fee structure deleted', 'info');
    } else if (deleteTarget.kind === 'payment') {
      deleteFeePayment(deleteTarget.id);
      showToast('Payment record deleted', 'info');
    } else if (deleteTarget.kind === 'expense') {
      deleteExpense(deleteTarget.id);
      showToast('Expense record deleted', 'info');
    }
    setDeleteTarget(null);
  };

  // CSV Exports
  const handleExportLedgerCsv = () => {
    exportRowsToCsv(
      `fee-ledger-${selectedSession.replace('/', '-')}-${selectedTerm.replace(/\s+/g, '-')}.csv`,
      ['Admission No', 'Student Name', 'Class', 'Total Billed (NGN)', 'Total Paid (NGN)', 'Balance (NGN)', 'Status'],
      filteredLedgerRows.map((r) => [
        r.student.serialNumber,
        r.fullName,
        r.className,
        r.totalBilled,
        r.totalPaid,
        r.balance,
        r.status,
      ])
    );
    showToast('Fee ledger exported to CSV');
  };

  const handleExportPaymentsCsv = () => {
    exportRowsToCsv(
      `fee-payments-${selectedSession.replace('/', '-')}.csv`,
      ['Receipt No', 'Date', 'Student Name', 'Admission No', 'Class', 'Fee Title', 'Category', 'Amount Paid (NGN)', 'Method', 'Reference', 'Recorded By'],
      filteredPayments.map((p) => [
        p.receiptNo,
        p.date.slice(0, 10),
        p.studentName,
        p.studentSerial,
        p.className,
        p.title,
        p.category,
        p.amountPaid,
        p.paymentMethod,
        p.reference || '',
        p.recordedBy,
      ])
    );
    showToast('Fee payments exported to CSV');
  };

  const handleExportExpensesCsv = () => {
    exportRowsToCsv(
      `school-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Title', 'Category', 'Vendor / Payee', 'Amount (NGN)', 'Method', 'Reference', 'Recorded By'],
      filteredExpenses.map((e) => [
        e.date.slice(0, 10),
        e.title,
        e.category,
        e.vendorOrPayee,
        e.amount,
        e.paymentMethod,
        e.reference || '',
        e.recordedBy,
      ])
    );
    showToast('Expenses exported to CSV');
  };

  // Applicable fee templates for selected student inside Payment Modal
  const selectedPaymentStudent = db.students.find((s) => s.id === paymentForm.studentId);
  const studentApplicableFees = selectedPaymentStudent
    ? getStructuresForStudent(selectedPaymentStudent.classId, paymentForm.session, paymentForm.term)
    : [];

  // Selected payment student balance snapshot for receipt modal
  const receiptStudentSummary = useMemo(() => {
    if (!receiptPayment) return null;
    const applicable = getStructuresForStudent(
      receiptPayment.classId,
      receiptPayment.session,
      receiptPayment.term
    );
    const totalBilled = applicable.reduce((s, f) => s + (Number(f.amount) || 0), 0);
    const totalPaid = feePayments
      .filter(
        (p) =>
          p.studentId === receiptPayment.studentId &&
          p.session === receiptPayment.session &&
          p.term === receiptPayment.term
      )
      .reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    return {
      totalBilled,
      totalPaid,
      balance: Math.max(0, totalBilled - totalPaid),
    };
  }, [receiptPayment, feeStructures, feePayments]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <Wallet className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 font-display text-lg font-bold text-slate-800">
          Administrator Access Required
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          School bursary, fee collection, and expense records are managed by the School Administrator.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-teal-600 font-semibold text-xs uppercase tracking-wider">
            <Wallet className="h-4 w-4" />
            School Bursary &amp; Financial Ledger
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Finance, School Fees &amp; Expenses
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Configure class fee bills, collect student payments with printable receipts, monitor store revenue, and track school expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedSession}
            onChange={(e) => setSelectedSession(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            {db.schoolInfo.availableSessions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as TermName | 'ALL')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="ALL">All Terms</option>
            {TERMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => openRecordPayment()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Record Fee Payment
          </button>

          <button
            type="button"
            onClick={openAddExpense}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <TrendingDown className="h-4 w-4 text-rose-500" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Total Revenue (All-Time)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatNaira(overviewStats.totalRevenueAll)}
          </p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            Fees {formatNaira(overviewStats.allTimeFees)} + Store {formatNaira(storeMetrics.paidSalesTotal)}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Fees Collected ({selectedTerm === 'ALL' ? 'Session' : selectedTerm})
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Banknote className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatNaira(overviewStats.feesCollectedPeriod)}
          </p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {overviewStats.collectionRate}% of {formatNaira(overviewStats.totalBilledPeriod)} billed
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Outstanding Fees
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {formatNaira(overviewStats.outstandingFeesPeriod)}
          </p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {overviewStats.clearedCount} cleared · {overviewStats.partPaidCount} partial · {overviewStats.unpaidCount} unpaid
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Net Cash Balance
            </span>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                overviewStats.netCashBalance >= 0
                  ? 'bg-indigo-50 text-indigo-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              <Landmark className="h-5 w-5" />
            </div>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tabular-nums ${
              overviewStats.netCashBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
            }`}
          >
            {formatNaira(overviewStats.netCashBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            Expenses {formatNaira(overviewStats.allTimeDirectExpenses)} + Restock {formatNaira(storeMetrics.restockTotal)}
          </p>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'overview', label: 'Overview & Cashflow', icon: Landmark },
                { id: 'ledger', label: `Student Fee Ledger (${activeStudents.length})`, icon: Users },
                { id: 'payments', label: `Payments & Receipts (${periodFeePayments.length})`, icon: Receipt },
                { id: 'structures', label: `Fee Setup (${feeStructures.length})`, icon: Layers },
                { id: 'expenses', label: `School Expenses (${expenses.length})`, icon: TrendingDown },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 text-teal-700 border border-teal-200'
                      : 'text-slate-600 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: OVERVIEW & CASHFLOW */}
        {activeTab === 'overview' && (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cashflow Breakdown */}
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Cashflow Breakdown (Fees + Inventory Store + Expenses)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Real-time school bursary ledger combined with paid Inventory &amp; Store sales
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <ArrowDownLeft className="h-4 w-4" /> Total Cash Inflows
                      </span>
                      <span className="tabular-nums font-bold">{formatNaira(overviewStats.totalRevenueAll)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Student Fee Payments ({feePayments.length})</span>
                      <span className="font-semibold tabular-nums">{formatNaira(overviewStats.allTimeFees)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="flex items-center gap-1">
                        <ShoppingBag className="h-3.5 w-3.5 text-teal-600" />
                        Paid Store Sales ({storeMetrics.paidSalesCount})
                      </span>
                      <span className="font-semibold tabular-nums">{formatNaira(storeMetrics.paidSalesTotal)}</span>
                    </div>
                    {storeMetrics.pendingSalesTotal > 0 && (
                      <div className="flex justify-between text-[11px] text-amber-700 pt-1 border-t border-emerald-100">
                        <span>Pending Store Receivables</span>
                        <span className="font-semibold tabular-nums">{formatNaira(storeMetrics.pendingSalesTotal)}</span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
                      <span className="flex items-center gap-1.5">
                        <ArrowUpRight className="h-4 w-4" /> Total Cash Outflows
                      </span>
                      <span className="tabular-nums font-bold">{formatNaira(overviewStats.totalOutflowAll)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Recorded School Expenses ({expenses.length})</span>
                      <span className="font-semibold tabular-nums">
                        {formatNaira(overviewStats.allTimeDirectExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Store Inventory Restocks ({storeMetrics.restockCount})</span>
                      <span className="font-semibold tabular-nums">{formatNaira(storeMetrics.restockTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Payment Method Distribution */}
                <div className="pt-2">
                  <p className="text-xs font-semibold text-slate-700 mb-3">
                    Fee Collection by Payment Method ({selectedSession} · {selectedTerm === 'ALL' ? 'All Terms' : selectedTerm})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {PAYMENT_METHODS.map((method) => {
                      const amt = overviewStats.methodTotals[method] || 0;
                      const pct =
                        overviewStats.feesCollectedPeriod > 0
                          ? Math.round((amt / overviewStats.feesCollectedPeriod) * 100)
                          : 0;
                      return (
                        <div key={method} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                            <CreditCard className="h-3.5 w-3.5 text-teal-600" />
                            {method}
                          </div>
                          <p className="mt-1.5 font-display text-sm font-bold text-slate-900 tabular-nums">
                            {formatNaira(amt)}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">{pct}% of fees</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quick Actions & Fee Setup Prompt */}
              <div className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">Bursary Quick Actions</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Manage fee schedules and daily cash transactions cleanly without affecting exam computation.
                  </p>

                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => openAddStructure()}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span>Create Fee Structure Item</span>
                      <Plus className="h-4 w-4 text-teal-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ledger')}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span>View Student Fee Balances</span>
                      <Users className="h-4 w-4 text-teal-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openRecordPayment()}
                      className="flex w-full items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition-colors cursor-pointer"
                    >
                      <span>Collect School Fees &amp; Print Receipt</span>
                      <Receipt className="h-4 w-4 text-teal-700" />
                    </button>
                    <button
                      type="button"
                      onClick={openAddExpense}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span>Record School Expense</span>
                      <TrendingDown className="h-4 w-4 text-rose-500" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span>Active Fee Items ({selectedSession})</span>
                    <span className="tabular-nums">
                      {feeStructures.filter((f) => f.session === selectedSession).length}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {feeStructures.length === 0
                      ? 'Start by adding fee structure items under Fee Setup so student balances calculate automatically.'
                      : 'Student Fee Ledger automatically totals all matching class and term fee items.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Recent Financial Activity */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-800">Recent Financial Activity</h3>
                <span className="text-[11px] text-slate-500">Latest 12 inflows &amp; outflows</span>
              </div>
              <div className="divide-y divide-slate-100">
                {recentActivity.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No financial transactions recorded yet. Record a fee payment, expense, or store sale to get started.
                  </div>
                ) : (
                  recentActivity.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50/70">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            item.isInflow ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                          }`}
                        >
                          {item.isInflow ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            <span className="font-medium text-slate-600">{item.kind}</span> · {item.subtitle} ·{' '}
                            {new Date(item.date).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold tabular-nums shrink-0 ml-4 ${
                          item.isInflow ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {item.isInflow ? '+' : '-'}
                        {formatNaira(item.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STUDENT FEE LEDGER */}
        {activeTab === 'ledger' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/60">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search student or admission no..."
                    className="rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs focus:border-teal-500 focus:outline-none w-56"
                  />
                </div>

                <select
                  value={ledgerClassFilter}
                  onChange={(e) => setLedgerClassFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">All Classes</option>
                  {db.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={ledgerStatusFilter}
                  onChange={(e) => setLedgerStatusFilter(e.target.value as typeof ledgerStatusFilter)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Cleared">Cleared</option>
                  <option value="Part Paid">Part Paid</option>
                  <option value="Unpaid">Unpaid</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportLedgerCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600" />
                Export CSV
              </button>
            </div>

            {feeStructures.filter((f) => f.session === selectedSession).length === 0 && (
              <div className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
                <p className="text-xs text-amber-800">
                  No fee structures configured for <strong>{selectedSession}</strong> yet. Add fee items to auto-calculate student bills.
                </p>
                <button
                  type="button"
                  onClick={openAddStructure}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  + Add Fee Item
                </button>
              </div>
            )}

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Admission No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4 text-right">Total Billed</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLedgerRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No students found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredLedgerRows.map((row) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-600">{row.student.serialNumber}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.fullName}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {row.className} {row.student.subclass ? `(${row.student.subclass})` : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-slate-700 tabular-nums">
                          {formatNaira(row.totalBilled)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                          {formatNaira(row.totalPaid)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatNaira(row.balance)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {row.status === 'Cleared' ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Cleared
                            </span>
                          ) : row.status === 'Part Paid' ? (
                            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                              Part Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                              Unpaid
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openRecordPayment(row.student.id, row.balance > 0 ? row.balance : undefined)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            Collect Fee
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: FEE PAYMENTS & RECEIPTS */}
        {activeTab === 'payments' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/60">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search receipt, student, fee..."
                    className="rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs focus:border-teal-500 focus:outline-none w-56"
                  />
                </div>

                <select
                  value={paymentClassFilter}
                  onChange={(e) => setPaymentClassFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">All Classes</option>
                  {db.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={paymentMethodFilter}
                  onChange={(e) => setPaymentMethodFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">All Methods</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPaymentsCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => openRecordPayment()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0b7c71] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Record Payment
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Receipt No</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4">Fee Item</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No fee payments recorded for this period yet.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-teal-700">{p.receiptNo}</td>
                        <td className="py-3 px-4 text-slate-500 tabular-nums">
                          {new Date(p.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{p.studentName}</p>
                          <p className="text-[11px] font-mono text-slate-400">{p.studentSerial}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.className}</td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{p.title}</p>
                          <p className="text-[11px] text-slate-400">
                            {p.category} · {p.term}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {p.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700 tabular-nums">
                          {formatNaira(p.amountPaid)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(p)}
                              title="View / Print Official Receipt"
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Receipt
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'payment',
                                  id: p.id,
                                  label: `${p.receiptNo} (${p.studentName})`,
                                })
                              }
                              title="Delete Payment Record"
                              className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: FEE STRUCTURE SETUP */}
        {activeTab === 'structures' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/60">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-800">
                  Configured School Fee Schedule
                </h3>
                <p className="text-xs text-slate-500">
                  Define tuition and levies per class and term. Matching items automatically form each student&apos;s bill.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddStructure}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b7c71] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Fee Item
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Fee Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Applicable Class</th>
                    <th className="py-3 px-4">Session &amp; Term</th>
                    <th className="py-3 px-4 text-center">Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {feeStructures.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No fee structure items configured yet. Click &ldquo;Add Fee Item&rdquo; to set up tuition or levies.
                      </td>
                    </tr>
                  ) : (
                    feeStructures.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">{item.title}</td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">
                          {item.classId === 'ALL' ? 'All Classes' : classMap.get(item.classId) || item.classId}
                        </td>
                        <td className="py-3 px-4 text-slate-600 tabular-nums">
                          {item.session} · {item.term === 'ALL' ? 'Every Term' : item.term}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              item.compulsory
                                ? 'bg-teal-50 text-teal-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.compulsory ? 'Compulsory' : 'Optional'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatNaira(item.amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditStructure(item)}
                              title="Edit Fee Item"
                              className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'structure',
                                  id: item.id,
                                  label: item.title,
                                })
                              }
                              title="Delete Fee Item"
                              className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: SCHOOL EXPENSES */}
        {activeTab === 'expenses' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/60">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    placeholder="Search expense or vendor..."
                    className="rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs focus:border-teal-500 focus:outline-none w-56"
                  />
                </div>

                <select
                  value={expenseCatFilter}
                  onChange={(e) => setExpenseCatFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="ALL">All Expense Categories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExpensesCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={openAddExpense}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Record Expense
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Vendor / Payee</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No school expenses recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-slate-500 tabular-nums">
                          {new Date(exp.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{exp.title}</p>
                          {exp.notes && <p className="text-[11px] text-slate-400">{exp.notes}</p>}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{exp.vendorOrPayee}</td>
                        <td className="py-3 px-4 text-slate-600">{exp.paymentMethod}</td>
                        <td className="py-3 px-4 text-right font-bold text-rose-700 tabular-nums">
                          {formatNaira(exp.amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditExpense(exp)}
                              title="Edit Expense"
                              className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'expense',
                                  id: exp.id,
                                  label: exp.title,
                                })
                              }
                              title="Delete Expense"
                              className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: ADD / EDIT FEE STRUCTURE */}
      {structureModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingStructure ? 'Edit Fee Structure Item' : 'Add Fee Structure Item'}
              </h2>
              <button
                type="button"
                onClick={() => setStructureModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStructure} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fee Title</label>
                <input
                  type="text"
                  value={structureForm.title}
                  onChange={(e) => setStructureForm({ ...structureForm, title: e.target.value })}
                  placeholder="e.g. 1st Term Tuition Fee"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={structureForm.category}
                    onChange={(e) =>
                      setStructureForm({ ...structureForm, category: e.target.value as FeeCategory })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {FEE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₦)</label>
                  <input
                    type="number"
                    min="1"
                    value={structureForm.amount}
                    onChange={(e) => setStructureForm({ ...structureForm, amount: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Class</label>
                  <select
                    value={structureForm.classId}
                    onChange={(e) => setStructureForm({ ...structureForm, classId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    <option value="ALL">All Classes</option>
                    {db.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Session</label>
                  <select
                    value={structureForm.session}
                    onChange={(e) => setStructureForm({ ...structureForm, session: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {db.schoolInfo.availableSessions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Term</label>
                  <select
                    value={structureForm.term}
                    onChange={(e) => setStructureForm({ ...structureForm, term: e.target.value as TermName | 'ALL' })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    <option value="ALL">Every Term</option>
                    {TERMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={structureForm.compulsory}
                  onChange={(e) => setStructureForm({ ...structureForm, compulsory: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Compulsory fee for matching students
              </label>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setStructureModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0D9488] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] cursor-pointer"
                >
                  {editingStructure ? 'Save Changes' : 'Save Fee Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD FEE PAYMENT */}
      {paymentModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Record Student Fee Payment</h2>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                <select
                  value={paymentForm.studentId}
                  onChange={(e) => handlePaymentStudentChange(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                >
                  <option value="">-- Choose Student --</option>
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {getStudentFullName(s)} ({s.serialNumber}) · {classMap.get(s.classId) || s.classId}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Session</label>
                  <select
                    value={paymentForm.session}
                    onChange={(e) => setPaymentForm({ ...paymentForm, session: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {db.schoolInfo.availableSessions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Term</label>
                  <select
                    value={paymentForm.term}
                    onChange={(e) => setPaymentForm({ ...paymentForm, term: e.target.value as TermName })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {TERMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {studentApplicableFees.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Configured Fee Item (Optional)
                  </label>
                  <select
                    value={paymentForm.feeItemId}
                    onChange={(e) => handleFeeTemplateChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {studentApplicableFees.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title} ({formatNaira(f.amount)})
                      </option>
                    ))}
                    <option value="CUSTOM">Custom Payment Description</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Title</label>
                  <input
                    type="text"
                    value={paymentForm.title}
                    onChange={(e) => setPaymentForm({ ...paymentForm, title: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={paymentForm.category}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, category: e.target.value as FeeCategory })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {FEE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Paid (₦)</label>
                  <input
                    type="number"
                    min="1"
                    value={paymentForm.amountPaid}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amountPaid: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={paymentForm.paymentMethod}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={paymentForm.date}
                    onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bank / POS Reference
                  </label>
                  <input
                    type="text"
                    value={paymentForm.reference}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                    placeholder="Optional teller or transfer ref"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                    placeholder="e.g. Paid by parent"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0D9488] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0b7c71] cursor-pointer"
                >
                  Save &amp; Generate Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT SCHOOL EXPENSE */}
      {expenseModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingExpense ? 'Edit School Expense' : 'Record School Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Title</label>
                <input
                  type="text"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  placeholder="e.g. Diesel for School Generator"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, category: e.target.value as ExpenseCategory })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₦)</label>
                  <input
                    type="number"
                    min="1"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor / Payee</label>
                  <input
                    type="text"
                    value={expenseForm.vendorOrPayee}
                    onChange={(e) => setExpenseForm({ ...expenseForm, vendorOrPayee: e.target.value })}
                    placeholder="Payee name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={expenseForm.paymentMethod}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={expenseForm.date}
                    onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Voucher / Reference</label>
                  <input
                    type="text"
                    value={expenseForm.reference}
                    onChange={(e) => setExpenseForm({ ...expenseForm, reference: e.target.value })}
                    placeholder="Optional receipt/voucher no."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={expenseForm.notes}
                    onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                    placeholder="Optional details"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 cursor-pointer"
                >
                  {editingExpense ? 'Save Changes' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: OFFICIAL PRINTABLE FEE RECEIPT */}
      {receiptPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-slate-200 print:shadow-none print:border-slate-300 print:max-w-none">
            <div className="no-print flex items-center justify-between pb-4 mb-5 border-b border-slate-100">
              <span className="text-xs font-semibold text-teal-700 uppercase tracking-wider">
                Official School Fee Receipt
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0b7c71] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptPayment(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Receipt Body */}
            <div className="space-y-5 text-xs text-slate-700">
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div className="flex items-center gap-3">
                  {db.schoolInfo.logoUrl && (
                    <img
                      src={db.schoolInfo.logoUrl}
                      alt={db.schoolInfo.name}
                      className="h-12 w-12 rounded-lg object-contain border border-slate-200"
                    />
                  )}
                  <div>
                    <h2 className="font-display text-lg font-bold uppercase text-slate-900">
                      {db.schoolInfo.name}
                    </h2>
                    <p className="text-[11px] text-slate-500">{db.schoolInfo.address}</p>
                    <p className="text-[11px] text-slate-500">
                      {db.schoolInfo.phone} · {db.schoolInfo.email}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-block rounded-md bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800 border border-teal-200">
                    {receiptPayment.receiptNo}
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Date: {new Date(receiptPayment.date).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 border border-slate-200">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Received From</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{receiptPayment.studentName}</p>
                  <p className="text-[11px] font-mono text-slate-600">
                    Admission No: {receiptPayment.studentSerial}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Class &amp; Academic Term</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{receiptPayment.className}</p>
                  <p className="text-[11px] text-slate-600">
                    {receiptPayment.session} · {receiptPayment.term}
                  </p>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold">
                    <th className="py-2.5 px-3 text-left border-b border-slate-200">Description</th>
                    <th className="py-2.5 px-3 text-left border-b border-slate-200">Category</th>
                    <th className="py-2.5 px-3 text-left border-b border-slate-200">Method / Ref</th>
                    <th className="py-2.5 px-3 text-right border-b border-slate-200">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 px-3 font-semibold text-slate-900">{receiptPayment.title}</td>
                    <td className="py-3 px-3">{receiptPayment.category}</td>
                    <td className="py-3 px-3">
                      {receiptPayment.paymentMethod}
                      {receiptPayment.reference ? ` (${receiptPayment.reference})` : ''}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatNaira(receiptPayment.amountPaid)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {receiptStudentSummary && receiptStudentSummary.totalBilled > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 bg-slate-50/70 tabular-nums">
                  <div>
                    <span className="text-slate-500">Term Bill: </span>
                    <strong className="text-slate-800">{formatNaira(receiptStudentSummary.totalBilled)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Total Paid: </span>
                    <strong className="text-emerald-700">{formatNaira(receiptStudentSummary.totalPaid)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Balance Due: </span>
                    <strong
                      className={
                        receiptStudentSummary.balance > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }
                    >
                      {formatNaira(receiptStudentSummary.balance)}
                    </strong>
                  </div>
                </div>
              )}

              <div className="flex items-end justify-between pt-6 border-t border-slate-200">
                <div>
                  <p className="text-[11px] text-slate-500">
                    Recorded by: <strong className="text-slate-800">{receiptPayment.recordedBy}</strong>
                  </p>
                  {receiptPayment.notes && (
                    <p className="mt-1 text-[11px] text-slate-500">Note: {receiptPayment.notes}</p>
                  )}
                </div>
                <div className="text-right">
                  {db.schoolInfo.stampUrl && (
                    <img
                      src={db.schoolInfo.stampUrl}
                      alt="Official School Stamp"
                      className="ml-auto mb-1 h-12 object-contain"
                    />
                  )}
                  <div className="w-40 border-t border-slate-400 pt-1 text-[11px] font-semibold text-slate-600">
                    Bursar / Authorized Signature
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INLINE DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h3 className="font-display text-base font-bold text-slate-900">Confirm Deletion</h3>
            <p className="mt-2 text-xs text-slate-600">
              Are you sure you want to remove <strong className="text-slate-900">{deleteTarget.label}</strong>? This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
