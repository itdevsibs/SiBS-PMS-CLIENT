import { useState } from "react";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import ImportProgressModal from "@/components/common/ui/ImportProgressModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import WfmBatchDetailsModal from "@/components/modules/wfm/imports/WfmBatchDetailsModal";
import WfmCardUploadsModal from "@/components/modules/wfm/imports/WfmCardUploadsModal";
import WfmReadOnlyExcelModal from "@/components/modules/wfm/imports/WfmReadOnlyExcelModal";
import {
  AddedUploadSuccessModal,
  DuplicateUploadAlertModal,
  EmptyUploadAlertModal,
  RemovedUploadSuccessModal,
} from "@/components/modules/wfm/imports/WfmStatusFeedbackModals";
import WfmTaskOrderModal from "@/components/modules/wfm/imports/WfmTaskOrderModal";
import WfmReviewImportModal from "@/components/modules/wfm/imports/WfmReviewImportModal";
import WfmWarningsModal from "@/components/modules/wfm/imports/WfmWarningsModal";
import WfmRejectedModal from "@/components/modules/wfm/imports/WfmRejectedModal";
import WfmDuplicatesModal from "@/components/modules/wfm/imports/WfmDuplicatesModal";

export default function WfmImportModals({
  // Task Order
  pendingTaskOrderUpload,
  selectedTaskOrderId,
  setSelectedTaskOrderId,
  onCancelTaskOrderUpload,
  onConfirmTaskOrderUpload,

  // Review Import: reporting dates and optional note
  pendingReviewUpload,
  reportDateFrom,
  setReportDateFrom,
  reportDateTo,
  setReportDateTo,
  importNote,
  setImportNote,
  onCancelReviewImport,
  onConfirmReviewImport,

  // Card Uploads
  activeOpenCard,
  onCloseCardUploads,
  uploadedDataSearch,
  setUploadedDataSearch,
  handleOpenBatchDetails,
  setUploadToRemove,

  // Batch Details
  selectedUploadDetails,
  onCloseBatchDetails,

  // Warnings, Rejected & Duplicates
  isWarningsModalOpen,
  onCloseWarnings,
  isRejectedModalOpen,
  onCloseRejected,
  isDuplicatesModalOpen,
  onCloseDuplicates,
  uploadsByCard,
  selectedAccount,

  // Status Alerts
  duplicateUploadAlert,
  onCloseDuplicateAlert,
  addedUpload,
  onCloseAddedUpload,
  removedUpload,
  onCloseRemovedUpload,

  // Confirmation & Progress
  uploadToRemove,
  onCancelRemoveUpload,
  onConfirmRemoveUpload,
  showLogoutModal,
  onCancelLogout,
  onConfirmLogout,
  isLoggingOut,
  isUploading,
  importFileName,
  uploadingCardTitle,
  uploadProgress,
  importStage,
  importProgressDetail,
  errorModalInfo,
  onCloseErrorInfo,
}) {
  const [selectedRawBatch, setSelectedRawBatch] = useState(null);

  return (
    <>
      {/* Task Order Selection Modal */}
      <WfmTaskOrderModal
        pendingTaskOrderUpload={pendingTaskOrderUpload}
        selectedTaskOrderId={selectedTaskOrderId}
        setSelectedTaskOrderId={setSelectedTaskOrderId}
        onCancel={onCancelTaskOrderUpload}
        onConfirm={onConfirmTaskOrderUpload}
      />

      {/* One review step before the existing import progress workflow */}
      <WfmReviewImportModal
        pendingReviewUpload={pendingReviewUpload}
        reportDateFrom={reportDateFrom}
        setReportDateFrom={setReportDateFrom}
        reportDateTo={reportDateTo}
        setReportDateTo={setReportDateTo}
        importNote={importNote}
        setImportNote={setImportNote}
        onCancel={onCancelReviewImport}
        onConfirm={onConfirmReviewImport}
      />

      {/* Card Uploads Modal */}
      <WfmCardUploadsModal
        activeOpenCard={activeOpenCard}
        onClose={onCloseCardUploads}
        uploadedDataSearch={uploadedDataSearch}
        setUploadedDataSearch={setUploadedDataSearch}
        uploadsByCard={uploadsByCard}
        handleOpenBatchDetails={handleOpenBatchDetails}
        onOpenRawData={(batch) => setSelectedRawBatch(batch)}
        setUploadToRemove={setUploadToRemove}
      />

      {/* Batch Details Modal */}
      <WfmBatchDetailsModal
        selectedUploadDetails={selectedUploadDetails}
        activeOpenCard={activeOpenCard}
        onOpenRawData={(batch) => setSelectedRawBatch(batch)}
        onClose={onCloseBatchDetails}
      />

      {/* Read-Only Excel Preview Modal */}
      <WfmReadOnlyExcelModal
        isOpen={Boolean(selectedRawBatch)}
        batch={selectedRawBatch}
        onClose={() => setSelectedRawBatch(null)}
      />

      {/* Warnings Overview Modal */}
      <WfmWarningsModal
        isOpen={isWarningsModalOpen}
        onClose={onCloseWarnings}
        uploadsByCard={uploadsByCard}
        selectedAccount={selectedAccount}
        handleOpenBatchDetails={handleOpenBatchDetails}
        setUploadToRemove={setUploadToRemove}
      />

      {/* Rejected Records Modal */}
      <WfmRejectedModal
        isOpen={isRejectedModalOpen}
        onClose={onCloseRejected}
        uploadsByCard={uploadsByCard}
        selectedAccount={selectedAccount}
        handleOpenBatchDetails={handleOpenBatchDetails}
        setUploadToRemove={setUploadToRemove}
      />

      {/* Duplicates Modal */}
      <WfmDuplicatesModal
        isOpen={isDuplicatesModalOpen}
        onClose={onCloseDuplicates}
        uploadsByCard={uploadsByCard}
        selectedAccount={selectedAccount}
        handleOpenBatchDetails={handleOpenBatchDetails}
        setUploadToRemove={setUploadToRemove}
      />

      {/* Upload Feedback & Confirmation Modals */}
      <DuplicateUploadAlertModal
        duplicateUploadAlert={duplicateUploadAlert}
        onClose={onCloseDuplicateAlert}
      />

      <AddedUploadSuccessModal
        addedUpload={addedUpload}
        onClose={onCloseAddedUpload}
        handleOpenBatchDetails={handleOpenBatchDetails}
      />

      <RemovedUploadSuccessModal
        removedUpload={removedUpload}
        onClose={onCloseRemovedUpload}
      />

      <ConfirmationModal
        isOpen={Boolean(uploadToRemove)}
        title="Remove imported data"
        message={`Are you sure you want to remove ${uploadToRemove?.fileName || "this file"} from ${activeOpenCard?.title || "this raw data"}? This will permanently delete the batch and all its database records.`}
        cancelText="Cancel"
        confirmText="Remove"
        onCancel={onCancelRemoveUpload}
        onConfirm={onConfirmRemoveUpload}
        tone="neutral"
        zIndex="z-[130]"
      />

      <ConfirmationModal
        isOpen={showLogoutModal}
        title="Confirm logout"
        message="Are you sure you want to logout?"
        cancelText="Cancel"
        confirmText="Logout"
        onCancel={onCancelLogout}
        onConfirm={onConfirmLogout}
        tone="neutral"
      />

      <LoadingModal
        isOpen={isLoggingOut}
        title="Logging out"
        message="Please wait while we end your session."
      />

      <ImportProgressModal
        isOpen={isUploading}
        fileName={importFileName}
        cardTitle={uploadingCardTitle}
        progressPercent={uploadProgress}
        currentStage={importStage}
        progressMessage={importProgressDetail?.message || ""}
        processedRows={importProgressDetail?.processedRows}
        totalRows={importProgressDetail?.totalRows}
      />

      <EmptyUploadAlertModal
        info={errorModalInfo?.kind === "empty-import" ? errorModalInfo : null}
        onClose={onCloseErrorInfo}
      />
      <ConfirmationModal
        isOpen={Boolean(errorModalInfo) && errorModalInfo.kind !== "empty-import"}
        title={errorModalInfo?.title || "Notification"}
        message={errorModalInfo?.message || "An issue occurred."}
        confirmText="OK"
        onConfirm={onCloseErrorInfo}
        tone="neutral"
      />
    </>
  );
}
