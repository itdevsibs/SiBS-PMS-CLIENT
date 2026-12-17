import { getUserAdminAccess } from "@/config/accessControl";
import { formatManilaDate, exactEodDateRange } from "./eodDate.js";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import DatePicker from "@/components/common/filters/DatePicker";
import MultiSelectDropdown from "@/components/common/filters/MultiSelectDropdown";
import EmailsDrillDownModalContent from "@/components/modules/kpi/EmailsDrillDownModalContent";
import TaskOrderVersionReportControls from "@/components/modules/taskorder-ledger/TaskOrderVersionReportControls";
import { getTaskOrderOptions } from "@/config/kpiFiltersConfig";
import { getCallSkills } from "@/lib/axios/kpis";
import useDashboardPage from "@/hooks/useDashboardPage";

export default function EmailsEodPage() {
  const dashboard = useDashboardPage();
  const managementView = [5,8].includes(getUserAdminAccess(dashboard.authUser));
  const userName = dashboard.authUser?.name || dashboard.authUser?.username || dashboard.userName || "User";
  const [selectedDate, setSelectedDate] = useState(formatManilaDate);
  const [selectedVersion, setSelectedVersion] = useState("current");
  const [selectedTaskOrders, setSelectedTaskOrders] = useState([]);
  const [liveTaskOrders, setLiveTaskOrders] = useState([]);
  const [optionsError, setOptionsError] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);
    setOptionsError("");
    setLiveTaskOrders([]);
    getCallSkills({ onlyProfiles: true, taskOrderVersionId: selectedVersion })
      .then((res) => {
        if (!active) return;
        if (!Array.isArray(res?.taskOrders)) throw new Error("Published Task Orders are unavailable.");
        setLiveTaskOrders(res.taskOrders);
        if(managementView)setSelectedTaskOrders(current=>{const next=current.filter(to=>res.taskOrders.some(o=>o.value===to));return next.length===current.length?current:next;});
      })
      .catch((err) => {
        if (active) setOptionsError(err?.response?.data?.message || err?.message || "Could not load Task Orders.");
      })
      .finally(() => { if (active) setLoadingOptions(false); });
    return () => { active = false; };
  }, [selectedVersion, refreshKey, dashboard.authUser?.username, managementView]);

  const taskOrderOptions = useMemo(() => getTaskOrderOptions([], liveTaskOrders), [liveTaskOrders]);
  const filters = useMemo(() => ({
    taskOrder: selectedTaskOrders.join(",") || undefined,
    taskOrderVersionId: selectedVersion,
  }), [selectedTaskOrders, selectedVersion]);
  const series = useMemo(() => [{ key: selectedDate, label: selectedDate, ...exactEodDateRange(selectedDate) }], [selectedDate]);

  return (
    <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
      <AdminSidebar isMobileOpen={dashboard.isMobileSidebarOpen} modules={dashboard.modules}
        onLogoutClick={() => dashboard.setShowLogoutModal(true)} onMobileClose={() => dashboard.setIsMobileSidebarOpen(false)}
        userName={userName} userRole={dashboard.authUser?.email || dashboard.authUser?.roleLabel || "Workforce Management"} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader title="Emails EOD" subtitle="Workforce Management System" userName={userName}
          onMenuClick={() => dashboard.setIsMobileSidebarOpen(true)} onLogoutClick={() => dashboard.setShowLogoutModal(true)} />
        <main className="sibs-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-2.5 pt-2.5 sm:gap-3 sm:px-4 sm:pt-3 lg:px-5">
          {!managementView && <TaskOrderVersionReportControls value={selectedVersion} onChange={(version) => {
            setSelectedVersion(version); setSelectedTaskOrders([]); setLiveTaskOrders([]);
          }} allowCompare={false} />}
          <div className="sibs-card relative z-40 shrink-0 overflow-visible bg-white p-2 shadow-xs sm:p-2.5">
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-3 sm:gap-2.5">
              <MultiSelectDropdown label="Task Order" value={selectedTaskOrders}
                onChange={(value) => setSelectedTaskOrders(Array.isArray(value) ? value : [])}
                options={taskOrderOptions} placeholder={loadingOptions ? "Loading Task Orders..." : managementView ? "All Assigned Task Orders" : "All Task Orders"}
                allOptionLabel={managementView?"All Assigned Task Orders":"All Task Orders"} disabled={loadingOptions || Boolean(optionsError)} />
              <DatePicker label="Select Date" value={selectedDate} onChange={(date) => setSelectedDate(date || formatManilaDate())} getTodayDate={formatManilaDate} resetOnClear />
              <button type="button" onClick={() => setRefreshKey((key) => key + 1)}
                className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#042c51] px-3 text-xs font-bold text-white hover:bg-[#063d70]">
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
          </div>
          {optionsError && <div role="alert" className="flex shrink-0 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800"><AlertCircle size={14} />{optionsError}</div>}
          <EmailsDrillDownModalContent key={JSON.stringify([refreshKey, selectedDate, selectedVersion, selectedTaskOrders, dashboard.authUser?.username, managementView])} standalone series={series} selectedIndex={0} filters={filters} />
        </main>
      </div>
      <ConfirmationModal isOpen={dashboard.showLogoutModal} title="Confirm logout" message="Are you sure you want to logout?"
        cancelText="Cancel" confirmText="Logout" onCancel={() => dashboard.setShowLogoutModal(false)} onConfirm={dashboard.handleLogout} tone="neutral" />
      <LoadingModal isOpen={dashboard.isLoggingOut} title="Logging out" message="Please wait while we end your session." />
    </section>
  );
}
