import { recordAuditLog } from "@/lib/audit-logger";
// WFM page for uploading and managing raw data files.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import WfmAccountWorkspacesGrid from "@/components/modules/wfm/imports/WfmAccountWorkspacesGrid";
import WfmFilterBar from "@/components/modules/wfm/imports/WfmFilterBar";
import WfmImportModals from "@/components/modules/wfm/imports/WfmImportModals";
import WfmImportSummaryBar from "@/components/modules/wfm/imports/WfmImportSummaryBar";
import WfmImportPageHeader from "@/components/modules/wfm/imports/WfmImportPageHeader";
import WfmImportTwoColumnWorkspace from "@/components/modules/wfm/imports/WfmImportTwoColumnWorkspace";
import useDashboardPage from "@/hooks/useDashboardPage";
import { getAuthDisplayName } from "@/lib/auth";
import { recordLocalImportHistoryQuietly } from "@/lib/axios/import-history";
import { removeWfmGraphReportsForUpload } from "@/lib/wfm-graph-reports";
import { accountOptions, getRawDataCards } from "@/lib/wfm-raw-data-cards";
import { getCallSkills } from "@/lib/axios/kpis";
import { withSourceTaskOrderOptions } from "@/lib/wfm-task-order-source-options.js";
import {
  deleteUsVisaImportBatch,
  getUsVisaImportBatchDetails,
  getUsVisaImportConfig,
  getUsVisaImportHistory,
  getUsVisaImportSummary,
} from "@/lib/axios/us-visa-imports";
import {
  EMPTY_IMPORT_SUMMARY,
  RAW_DATA_UPLOADS_KEY,
  accountFilters,
  executeCardImport,
  getApiErrorMessage,
  getTaskOrderSearchText,
  groupRawDataCards,
  mapBatchToUpload,
  normalizeTaskOrderOption,
  normalizeUploadsByCard,
  readJsonCache,
  writeJsonCache,
} from "@/lib/wfm-import-utils";

function WfmImportDataPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dashboard = useDashboardPage();
  const userName = dashboard.userName || getAuthDisplayName(dashboard.authUser);
  const [uploadsByCard, setUploadsByCard] = useState(() =>
    normalizeUploadsByCard(readJsonCache(RAW_DATA_UPLOADS_KEY, {})),
  );
  // Only newly imported files in the current session are reflected on the cards
  const [newlyImportedByCard, setNewlyImportedByCard] = useState({});
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingCardTitle, setUploadingCardTitle] = useState("");
  const [importStage, setImportStage] = useState("uploading");
  const [importProgressDetail, setImportProgressDetail] = useState({
    message: "",
    processedRows: null,
    totalRows: null,
  });
  const [importFileName, setImportFileName] = useState("");
  const [importSummary, setImportSummary] = useState(EMPTY_IMPORT_SUMMARY);
  const [summaryRefreshVersion, setSummaryRefreshVersion] = useState(0);
  const [activeOpenCard, setActiveOpenCard] = useState(null);
  const [uploadToRemove, setUploadToRemove] = useState(null);
  const [selectedUploadDetails, setSelectedUploadDetails] = useState(null);
  const [addedUpload, setAddedUpload] = useState(null);
  const [removedUpload, setRemovedUpload] = useState(null);
  const [duplicateUploadAlert, setDuplicateUploadAlert] = useState(null);
  const [errorModalInfo, setErrorModalInfo] = useState(null);
  const [isWarningsModalOpen, setIsWarningsModalOpen] = useState(false);
  const [isRejectedModalOpen, setIsRejectedModalOpen] = useState(false);
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);
  const [rawDataSearch, setRawDataSearch] = useState("");
  const initialReportLevel =
    location.state?.level ||
    location.state?.reportType ||
    searchParams.get("level") ||
    searchParams.get("reportType") ||
    "";
  const [uploadedDataSearch, setUploadedDataSearch] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("US VISA");
  const [publishedTaskOrders, setPublishedTaskOrders] = useState([]);
  const [maxUsVisaFileSizeMb, setMaxUsVisaFileSizeMb] = useState(50);
  useEffect(() => {
    let active = true;
    getUsVisaImportConfig().then((result) => {
      const limit = Number(result?.maxFileSizeMb);
      if (active && Number.isFinite(limit) && limit > 0) setMaxUsVisaFileSizeMb(limit);
    }).catch((error) => console.warn("Unable to retrieve US Visa upload limit:", error?.message));
    return () => { active = false; };
  }, []);
  const [taskOrderProfilesLoaded, setTaskOrderProfilesLoaded] = useState(false);
  const [taskOrderProfilesError, setTaskOrderProfilesError] = useState("");
  useEffect(() => {
    let mounted = true;
    getCallSkills({onlyProfiles:true,taskOrderVersionId:'current'}).then((res) => {
      if (!mounted) return;
      if (!Array.isArray(res?.taskOrders)) throw new Error('Active Task Order profiles not returned.');
      setPublishedTaskOrders(res.taskOrders);
      setTaskOrderProfilesLoaded(true);
      setTaskOrderProfilesError("");
    }).catch((error) => {
      if (!mounted) return;
      setTaskOrderProfilesError(error?.message || 'Active Task Order profiles unavailable.');
      setTaskOrderProfilesLoaded(false);
    });
    return () => { mounted = false; };
  }, []);
  const [pendingTaskOrderUpload, setPendingTaskOrderUpload] = useState(null);
  const [selectedTaskOrderId, setSelectedTaskOrderId] = useState("");
  const [pendingReviewUpload, setPendingReviewUpload] = useState(null);
  const [reportDateFrom, setReportDateFrom] = useState(
    () => location.state?.reportDate || searchParams.get("reportDate") || "",
  );
  const [reportDateTo, setReportDateTo] = useState(
    () => location.state?.reportDate || searchParams.get("reportDate") || "",
  );
  const [importNote, setImportNote] = useState("");

  const filteredRawDataCards = useMemo(() => {
    const cards = withSourceTaskOrderOptions(getRawDataCards(selectedAccount),publishedTaskOrders,{loaded:taskOrderProfilesLoaded});
    const searchValue = rawDataSearch.trim().toLowerCase();
    if (!searchValue) return cards;

    return cards.filter(
      (card) =>
        card.title.toLowerCase().includes(searchValue) ||
        card.account.toLowerCase().includes(searchValue) ||
        (card.taskOrders || []).some((taskOrder) =>
          getTaskOrderSearchText(taskOrder).includes(searchValue),
        ),
    );
  }, [rawDataSearch, selectedAccount, publishedTaskOrders, taskOrderProfilesLoaded]);

  const filteredAccountOptions = useMemo(() => {
    const searchValue = rawDataSearch.trim().toLowerCase();
    if (!searchValue) return accountOptions;
    return accountOptions.filter((account) =>
      account.toLowerCase().includes(searchValue),
    );
  }, [rawDataSearch]);

  const sourceSystemCounts = useMemo(() => {
    const counts = {};
    for (const acc of accountOptions) {
      counts[acc] = getRawDataCards(acc).length;
    }
    return counts;
  }, []);

  const groupedRawDataCards = useMemo(
    () => groupRawDataCards(filteredRawDataCards),
    [filteredRawDataCards],
  );

  useEffect(() => {
    writeJsonCache(RAW_DATA_UPLOADS_KEY, uploadsByCard);
  }, [uploadsByCard]);

  const fetchDatabaseUploads = useCallback(async () => {
    try {
      const response = await getUsVisaImportHistory({ limit: 100 });
      if (response?.data && Array.isArray(response.data)) {
        const dbUploads = response.data.map(mapBatchToUpload).filter(Boolean);

        setUploadsByCard((current) => {
          const next = { ...current };
          for (const card of getRawDataCards("US VISA")) {
            const cardDbUploads = dbUploads.filter((u) => u.cardId === card.id);
            const cardLocalUploads = (next[card.id] || []).filter(
              (u) => !u.batchId && !u.id?.startsWith("batch-"),
            );
            next[card.id] = [...cardDbUploads, ...cardLocalUploads].sort(
              (a, b) => (b.uploadedAtMs || 0) - (a.uploadedAtMs || 0),
            );
          }
          return next;
        });
      }
    } catch (error) {
      console.warn("Could not sync database uploads:", error?.message);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;
    const syncInitialUploads = async () => {
      if (!isCancelled) await fetchDatabaseUploads();
    };
    void syncInitialUploads();
    return () => {
      isCancelled = true;
    };
  }, [fetchDatabaseUploads]);

  useEffect(() => {
    let isActive = true;
    const loadImportSummary = async () => {
      try {
        const response = await getUsVisaImportSummary({ account: selectedAccount });
        if (isActive) {
          setImportSummary(response?.summary || EMPTY_IMPORT_SUMMARY);
        }
      } catch (error) {
        if (isActive) {
          setImportSummary(EMPTY_IMPORT_SUMMARY);
          console.warn("Could not sync import summary:", error?.message);
        }
      }
    };
    void loadImportSummary();
    return () => {
      isActive = false;
    };
  }, [selectedAccount, summaryRefreshVersion]);

  const handleOpenBatchDetails = async (upload, initialIssueType = null) => {
    if (!upload) return;
    setSelectedUploadDetails({ ...upload, initialIssueType });

    if (upload?.batchId) {
      try {
        const details = await getUsVisaImportBatchDetails(upload.batchId);
        if (details?.batch) {
          setSelectedUploadDetails((prev) => {
            if (!prev || prev.batchId !== upload.batchId) return prev;
            return {
              ...prev,
              totalRows: details.batch.totalRows ?? prev.totalRows,
              validRows: details.batch.validRows ?? prev.validRows,
              invalidRows: details.batch.invalidRows ?? prev.invalidRows,
              duplicateRows: details.batch.duplicateRows ?? prev.duplicateRows,
              warningRows: details.batch.warningRows ?? prev.warningRows,
              displayStatus: details.batch.displayStatus ?? prev.displayStatus,
              mappingRows: details.batch.mappingRows ?? prev.mappingRows,
              unmappedRows: details.batch.unmappedRows ?? prev.unmappedRows,
              unassignedTaskOrderRows: details.batch.unassignedTaskOrderRows ?? prev.unassignedTaskOrderRows,
              infoRows: details.batch.infoRows ?? prev.infoRows,
              emailMetrics: details.batch.emailMetrics ?? prev.emailMetrics,
              batchStatus: details.batch.status ?? prev.batchStatus,
              reportDateFrom: details.batch.reportDateFrom ?? prev.reportDateFrom,
              reportDateTo: details.batch.reportDateTo ?? prev.reportDateTo,
              importNote: details.batch.importNote ?? prev.importNote,
            };
          });
        }
      } catch (err) {
        console.warn("Could not fetch latest batch details:", err?.message);
      }
    }
  };

  const processCardFile = async (card, file, uploadContext = {}) => {
    if (!file) return;

    const isUsVisa = card.account === "US VISA";
    const currentCardUploads = uploadsByCard[card.id] || [];
    const isDuplicate = currentCardUploads.some(
      (upload) => upload.fileName.toLowerCase() === file.name.toLowerCase(),
    );

    if (!isUsVisa && isDuplicate) {
      setDuplicateUploadAlert({
        fileName: file.name,
        rawDataTitle: card.title,
      });
      return;
    }

    setIsUploading(true);
    setUploadingCardTitle(card.title);
    setImportFileName(file.name);
    setImportStage(isUsVisa ? "uploading" : "reading");
    setUploadProgress(isUsVisa ? 0 : 15);
    setImportProgressDetail({
      message: isUsVisa
        ? "Uploading file to the ingestion service."
        : "Reading selected file.",
      processedRows: null,
      totalRows: null,
    });

    try {
      const result = await executeCardImport({
        card,
        file,
        uploadContext,
        onProgress: setUploadProgress,
        onStageChange: setImportStage,
        onProgressDetail: setImportProgressDetail,
      });

      if (result.isDuplicate) {
        setDuplicateUploadAlert({
          fileName: file.name,
          rawDataTitle: card.title,
        });
        return;
      }

      const { newUpload, batchResult } = result;

      setUploadsByCard((current) => ({
        ...current,
        [card.id]: [newUpload, ...(current[card.id] || [])],
      }));

      // Only the newly imported file is reflected on the card in this module
      setNewlyImportedByCard((current) => ({
        ...current,
        [card.id]: [newUpload],
      }));

      void fetchDatabaseUploads();
      setSummaryRefreshVersion((current) => current + 1);


      setAddedUpload({
        count: 1,
        rawDataTitle: card.title,
        fileName: file.name,
        batch: batchResult,
        upload: newUpload,
      });

      if (!isUsVisa) void recordLocalImportHistoryQuietly({
        action: "imported",
        account: card.account,
        rawDataTitle: card.title,
        fileName: file.name,
        message: `Imported ${file.name} to ${card.account} - ${card.title}.`,
      });

      try {
        recordAuditLog({
          action: "Upload",
          module: "Workforce Management",
          description: `Uploaded ${file.name} to ${card.account} - ${card.title}`,
          recordId: batchResult?.batchCode || batchResult?.id || "",
        });
      } catch {}
    } catch (error) {
      if (isUsVisa && error?.response?.data?.code === "DUPLICATE_FILE") {
        setDuplicateUploadAlert({
          fileName: file.name,
          rawDataTitle: card.title,
        });
        return;
      }

      if (isUsVisa && error?.response?.data?.code === "EMPTY_IMPORT_FILE") {
        setErrorModalInfo({
          title: "Empty File",
          message: "The uploaded file does not contain any data records. Please select a file with data and try again.",
          kind: "empty-import",
          fileName: file.name,
        });
        return;
      }

      console.error("Import failed:", error);
      setErrorModalInfo({
        title: "Import Failed",
        message: getApiErrorMessage(error, card),
      });
    } finally {
      setIsUploading(false);
      setUploadingCardTitle("");
      setImportFileName("");
      setUploadProgress(0);
      setImportStage("uploading");
      setImportProgressDetail({
        message: "",
        processedRows: null,
        totalRows: null,
      });
    }
  };

  const openReviewImport = (card, file, uploadContext = {}) => {
    setReportDateFrom("");
    setReportDateTo("");
    setImportNote("");
    setPendingReviewUpload({ card, file, uploadContext });
  };

  const handleCardFileSelect = async (card, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (card.account === "US VISA" && file.size > maxUsVisaFileSizeMb * 1024 * 1024) {
      setErrorModalInfo({ title: "File Too Large", message: `This file exceeds the US Visa upload limit of ${maxUsVisaFileSizeMb} MB.` });
      return;
    }

    // Prevent an unverified Task Order being selected while authoritative
    // profiles are loading or unavailable; employee-derived imports remain automatic.
    if (card.requiresTaskOrderSelection && !taskOrderProfilesLoaded) {
      setErrorModalInfo({ title: 'Task Orders unavailable', message: taskOrderProfilesError || 'Wait for active Task Order profiles before importing.' });
      return;
    }
    if (!card.requiresTaskOrderSelection) {
      openReviewImport(card, file);
      return;
    }

    const taskOrderOptions = (card.taskOrders || [])
      .map(normalizeTaskOrderOption)
      .filter((option) => option?.id);

    if (taskOrderOptions.length === 1) {
      openReviewImport(card, file, { taskOrderId: taskOrderOptions[0].id });
      return;
    }
    if (taskOrderOptions.length > 1) {
      setPendingTaskOrderUpload({ card, file, taskOrderOptions });
      setSelectedTaskOrderId("");
      return;
    }
    openReviewImport(card, file);
  };

  const handleConfirmTaskOrderUpload = () => {
    if (!pendingTaskOrderUpload) return;
    const validSelection = pendingTaskOrderUpload.taskOrderOptions.some(
      (option) => option.id === selectedTaskOrderId,
    );
    if (!validSelection) {
      setErrorModalInfo({
        title: "Task Order Required",
        message: `Select the Task Order represented by this ${pendingTaskOrderUpload.card?.title || "workbook"} before uploading.`,
      });
      return;
    }
    const pendingUpload = pendingTaskOrderUpload;
    const taskOrderId = selectedTaskOrderId;
    setPendingTaskOrderUpload(null);
    setSelectedTaskOrderId("");
    openReviewImport(pendingUpload.card, pendingUpload.file, { taskOrderId });
  };

  const handleCancelTaskOrderUpload = () => {
    setPendingTaskOrderUpload(null);
    setSelectedTaskOrderId("");
  };

  const handleCancelReviewImport = () => {
    setPendingReviewUpload(null);
    setReportDateFrom("");
    setReportDateTo("");
    setImportNote("");
  };

  const handleConfirmReviewImport = async () => {
    if (!pendingReviewUpload) return;
    const requiresDates = pendingReviewUpload.card.requiresReportingPeriod;
    const from = reportDateFrom.trim();
    const to = reportDateTo.trim();
    // Some workbooks provide the date in their metadata, others require user input.
    const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) &&
      new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
    if ((from && !validDate(from)) || (to && !validDate(to)) ||
        Boolean(from) !== Boolean(to) || (from && to && from > to) ||
        (requiresDates && (!from || !to))) {
      setErrorModalInfo({
        title: "Reporting Dates Required",
        message: requiresDates
          ? "Select valid Reporting Date From and To values (From cannot be after To)."
          : "Enter both reporting dates in order, or leave both blank to use the workbook dates.",
      });
      return;
    }
    if (Array.from(importNote.trim()).length > 200) {
      setErrorModalInfo({ title: "Import Note Too Long", message: "Maximum 200 characters." });
      return;
    }
    const pending = pendingReviewUpload;
    const context = {
      ...pending.uploadContext,
      reportDateFrom: from || undefined,
      reportDateTo: to || undefined,
      importNote: importNote.trim() || undefined,
    };
    handleCancelReviewImport();
    await processCardFile(pending.card, pending.file, context);
  };

  const handleRemoveUpload = async () => {
    if (!uploadToRemove) return;

    const selectedUploadToRemove = uploadToRemove;
    setUploadToRemove(null);

    const batchIdentifier =
      selectedUploadToRemove.batchId || selectedUploadToRemove.batchCode;

    if (batchIdentifier) {
      try {
        await deleteUsVisaImportBatch(batchIdentifier);
        await new Promise((resolve) => setTimeout(resolve, 400));
      } catch (error) {
        console.error("Unable to delete import batch:", error);
        setErrorModalInfo({
          title: "Unable to Remove Upload",
          message: error?.response?.data?.message || "The import batch could not be deleted. No data was removed.",
        });
        return;
      }
    } else {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    removeWfmGraphReportsForUpload(selectedUploadToRemove.id);

    setUploadsByCard((current) => ({
      ...current,
      [selectedUploadToRemove.cardId]: (
        current[selectedUploadToRemove.cardId] || []
      ).filter((u) => u.id !== selectedUploadToRemove.id),
    }));

    setNewlyImportedByCard((current) => ({
      ...current,
      [selectedUploadToRemove.cardId]: (
        current[selectedUploadToRemove.cardId] || []
      ).filter((u) => u.id !== selectedUploadToRemove.id),
    }));

    void fetchDatabaseUploads();
    setSummaryRefreshVersion((current) => current + 1);

    setRemovedUpload(selectedUploadToRemove);

    if (!batchIdentifier && (selectedUploadToRemove.account || activeOpenCard?.account) !== "US VISA") void recordLocalImportHistoryQuietly({
      action: "removed",
      account: selectedUploadToRemove.account || activeOpenCard?.account,
      rawDataTitle:
        selectedUploadToRemove.rawDataTitle ||
        activeOpenCard?.title ||
        "Raw Data",
      fileName: selectedUploadToRemove.fileName,
      message: `Removed ${selectedUploadToRemove.fileName} from ${
        selectedUploadToRemove.account || activeOpenCard?.account || "WFM"
      } - ${
        selectedUploadToRemove.rawDataTitle ||
        activeOpenCard?.title ||
        "Raw Data"
      }.`,
    });

    try {
      recordAuditLog({
        action: "Delete",
        module: "Workforce Management",
        description: `Deleted ${selectedUploadToRemove.fileName} from ${selectedUploadToRemove.account || activeOpenCard?.account || "WFM"} - ${selectedUploadToRemove.rawDataTitle || activeOpenCard?.title || "Raw Data"}`,
        recordId: batchIdentifier || "",
      });
    } catch {}
  };

  const handleRefreshCard = (cardId, groupCards = []) => {
    setNewlyImportedByCard((current) => {
      const next = { ...current };
      if (cardId) delete next[cardId];
      if (Array.isArray(groupCards)) {
        groupCards.forEach((c) => {
          if (c?.id) delete next[c.id];
        });
      }
      return next;
    });
    void fetchDatabaseUploads();
    setSummaryRefreshVersion((current) => current + 1);
  };

  function normalizeToolValue(val) {
  if (!val) return "ALL";
  const raw = String(val).toLowerCase();
  if (raw.includes("fusenet")) return "FuseNet";
  if (raw.includes("fusecom")) return "Fusecom";
  if (raw.includes("hero")) return "HeroDash";
  return "ALL";
}

  const handleOpenCard = (card, group) => {
    const targetLevel = card?.groupLabel || group?.label || "ALL";
    const rawTool = card?.sourceLabel || card?.sourceSystem || card?.title || "";
    const targetTool = normalizeToolValue(rawTool);
    const targetAccount = card?.account || selectedAccount;

    const params = new URLSearchParams();
    if (targetLevel && targetLevel !== "ALL") {
      params.set("level", targetLevel);
    }
    if (targetTool && targetTool !== "ALL") {
      params.set("tool", targetTool);
    }
    params.set("view", "list");
    const queryString = params.toString() ? `?${params.toString()}` : "";

    navigate(`/import-repository${queryString}`, {
      state: {
        selectedLevel: targetLevel,
        selectedTool: targetTool,
        selectedAccount: targetAccount === "All Accounts" ? "US VISA" : targetAccount,
        view: "list",
      },
    });
  };

  return (
    <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen bg-[#eef3f7] text-sibs-primary-1 overflow-hidden">
      <AdminSidebar
        isMobileOpen={dashboard.isMobileSidebarOpen}
        modules={dashboard.modules}
        onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        onMobileClose={() => dashboard.setIsMobileSidebarOpen(false)}
        userName={userName}
        userRole={dashboard.authUser?.email || dashboard.authUser?.roleLabel || "User"}
      />

      <main className="min-w-0 flex-1 flex flex-col h-full overflow-hidden">
        <AppHeader
          title="Import Data"
          subtitle="Performance Management System"
          onMenuClick={() => dashboard.setIsMobileSidebarOpen(true)}
          onLogoutClick={() => dashboard.setShowLogoutModal(true)}
        />

        <div className="sibs-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto bg-white p-3 sm:p-4 gap-3">
          <WfmImportSummaryBar
            importSummary={importSummary}
            onOpenWarnings={() => setIsWarningsModalOpen(true)}
            onOpenRejected={() => setIsRejectedModalOpen(true)}
            onOpenDuplicates={() => setIsDuplicatesModalOpen(true)}
          />

          {selectedAccount === "US VISA" && taskOrderProfilesError ? <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Task Order profiles unavailable: {taskOrderProfilesError}. Source-specific badges and manual Task Order choices are disabled until reloaded.</p> : null}
          {selectedAccount === "All Accounts" ? (
            <WfmAccountWorkspacesGrid
              accountOptions={filteredAccountOptions}
              sourceSystemCounts={sourceSystemCounts}
              onSelectAccount={(account) => {
                setSelectedAccount(account);
                setRawDataSearch("");
              }}
            />
          ) : (
            <WfmImportTwoColumnWorkspace
              key={initialReportLevel || "default"}
              maxFileSizeMb={maxUsVisaFileSizeMb}
              groupedCards={groupedRawDataCards}
              uploadsByCard={uploadsByCard}
              isUploading={isUploading}
              initialLevel={initialReportLevel}
              onFileSelect={handleCardFileSelect}
              onOpenCard={handleOpenCard}
              onOpenBatchDetails={handleOpenBatchDetails}
            />
          )}
        </div>
      </main>

      <WfmImportModals
        pendingTaskOrderUpload={pendingTaskOrderUpload}
        selectedTaskOrderId={selectedTaskOrderId}
        setSelectedTaskOrderId={setSelectedTaskOrderId}
        onCancelTaskOrderUpload={handleCancelTaskOrderUpload}
        onConfirmTaskOrderUpload={handleConfirmTaskOrderUpload}
        pendingReviewUpload={pendingReviewUpload}
        reportDateFrom={reportDateFrom}
        setReportDateFrom={setReportDateFrom}
        reportDateTo={reportDateTo}
        setReportDateTo={setReportDateTo}
        importNote={importNote}
        setImportNote={setImportNote}
        onCancelReviewImport={handleCancelReviewImport}
        onConfirmReviewImport={handleConfirmReviewImport}
        activeOpenCard={activeOpenCard}
        onCloseCardUploads={() => setActiveOpenCard(null)}
        uploadedDataSearch={uploadedDataSearch}
        setUploadedDataSearch={setUploadedDataSearch}
        handleOpenBatchDetails={handleOpenBatchDetails}
        setUploadToRemove={setUploadToRemove}
        selectedUploadDetails={selectedUploadDetails}
        onCloseBatchDetails={() => setSelectedUploadDetails(null)}
        isWarningsModalOpen={isWarningsModalOpen}
        onCloseWarnings={() => setIsWarningsModalOpen(false)}
        isRejectedModalOpen={isRejectedModalOpen}
        onCloseRejected={() => setIsRejectedModalOpen(false)}
        isDuplicatesModalOpen={isDuplicatesModalOpen}
        onCloseDuplicates={() => setIsDuplicatesModalOpen(false)}
        uploadsByCard={uploadsByCard}
        selectedAccount={selectedAccount}
        duplicateUploadAlert={duplicateUploadAlert}
        onCloseDuplicateAlert={() => setDuplicateUploadAlert(null)}
        addedUpload={addedUpload}
        onCloseAddedUpload={() => setAddedUpload(null)}
        removedUpload={removedUpload}
        onCloseRemovedUpload={() => setRemovedUpload(null)}
        uploadToRemove={uploadToRemove}
        onCancelRemoveUpload={() => setUploadToRemove(null)}
        onConfirmRemoveUpload={handleRemoveUpload}
        showLogoutModal={dashboard.showLogoutModal}
        onCancelLogout={() => dashboard.setShowLogoutModal(false)}
        onConfirmLogout={dashboard.handleLogout}
        isLoggingOut={dashboard.isLoggingOut}
        isUploading={isUploading}
        importFileName={importFileName}
        uploadingCardTitle={uploadingCardTitle}
        uploadProgress={uploadProgress}
        importStage={importStage}
        importProgressDetail={importProgressDetail}
        errorModalInfo={errorModalInfo}
        onCloseErrorInfo={() => setErrorModalInfo(null)}
      />
    </section>
  );
}

export default WfmImportDataPage;
