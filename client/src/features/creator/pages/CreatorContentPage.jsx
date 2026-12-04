
import { useCallback, useEffect, useState } from "react";

import {
  createVideoUpload,
  uploadVideoToStorage,
  completeVideoUpload,
  getCreatorMedia,
  publishCreatorMedia,
  unpublishCreatorMedia,
  updateCreatorMediaAccess,
} from "../../../api/services/mediaService";

const MAX_VIDEO_SIZE = 200 * 1024 * 1024;
const ACCEPTED_VIDEO_TYPES = ["video/mp4", "video/webm"];

function formatBytes(bytes) {
  if (!bytes) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;

  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatDate(date) {
  if (!date) return "Not available";

  return new Date(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatKes(amount) {
  return `KES ${Number(amount || 0).toLocaleString("en-KE")}`;
}

function getStatusStyle(status) {
  const styles = {
    UPLOADING: "bg-sky-50 text-sky-700 ring-sky-200",
    PROCESSING: "bg-amber-50 text-amber-700 ring-amber-200",
    READY: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    FAILED: "bg-red-50 text-red-700 ring-red-200",
    REJECTED: "bg-red-50 text-red-700 ring-red-200",
  };

  return styles[status] || "bg-slate-100 text-slate-700 ring-slate-200";
}

function getModerationLabel(status) {
  const labels = {
    PENDING: "Awaiting review",
    APPROVED: "Approved",
    REJECTED: "Rejected",
  };

  return labels[status] || "Not reviewed";
}

function getAccessLabel(media) {
  if (media.accessPolicy === "PURCHASE_ONLY") {
    return `Pay per video · ${formatKes(media.priceKes)}`;
  }

  if (media.accessPolicy === "SUBSCRIBERS_ONLY") {
    return "Subscribers only";
  }

  return "Free access";
}

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${getStatusStyle(status)}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status || "UNKNOWN"}
    </span>
  );
}

function PublicationBadge({ status }) {
  const published = status === "PUBLISHED";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
        published
          ? "bg-rose-50 text-rose-800"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {published ? "Published" : "Draft"}
    </span>
  );
}

function StatCard({ label, value, description, icon, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    amber: "bg-amber-100 text-amber-800",
    emerald: "bg-emerald-100 text-emerald-800",
    rose: "bg-rose-100 text-rose-800",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm ${tones[tone]}`}
        >
          {icon}
        </span>
      </div>

      <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
        {value}
      </p>

      <p className="mt-0.5 text-xs text-slate-500">{description}</p>
    </div>
  );
}

function UploadStep({ number, label, active, complete }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          complete
            ? "bg-emerald-100 text-emerald-800"
            : active
              ? "bg-rose-100 text-rose-800"
              : "bg-slate-100 text-slate-500"
        }`}
      >
        {complete ? "✓" : number}
      </span>

      <span
        className={`truncate text-xs font-semibold ${
          active || complete ? "text-slate-800" : "text-slate-400"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

function VideoAccessSettings({ media, onSave }) {
  const [accessPolicy, setAccessPolicy] = useState(
    media.accessPolicy || "FREE",
  );

  const [priceKes, setPriceKes] = useState(
    media.priceKes > 0 ? String(media.priceKes) : "",
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isPurchaseOnly = accessPolicy === "PURCHASE_ONLY";
  const numericPrice = Number(priceKes);

  const validPrice =
    !isPurchaseOnly ||
    (priceKes.trim() !== "" &&
      Number.isSafeInteger(numericPrice) &&
      numericPrice > 0);

  const savedPolicy = media.accessPolicy || "FREE";
  const savedPrice = media.priceKes || 0;
  const currentPrice = isPurchaseOnly ? numericPrice : 0;

  const hasChanges =
    accessPolicy !== savedPolicy || currentPrice !== savedPrice;

  const options = [
    {
      value: "FREE",
      title: "Free",
      description: "Everyone can watch this video when published.",
      icon: "◎",
    },
    {
      value: "SUBSCRIBERS_ONLY",
      title: "Subscribers only",
      description: "Only fans with an active subscription can watch.",
      icon: "♧",
    },
    {
      value: "PURCHASE_ONLY",
      title: "Pay per video",
      description: "Fans pay once to unlock this video.",
      icon: "◆",
    },
  ];

  async function handleSave() {
    if (!validPrice || !hasChanges || saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const updatedMedia = await onSave(media, {
        accessPolicy,
        priceKes: isPurchaseOnly ? numericPrice : 0,
      });

      setAccessPolicy(updatedMedia.accessPolicy);
      setPriceKes(
        updatedMedia.priceKes > 0
          ? String(updatedMedia.priceKes)
          : "",
      );

      setSuccess("Access settings saved successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Could not save your settings. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Access & pricing
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Choose how fans can access this video.
          </p>
        </div>

        <span className="mt-1 inline-flex w-fit items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 sm:mt-0">
          {getAccessLabel(media)}
        </span>
      </div>

      <div className="mt-3 grid gap-2 md:grid-cols-3">
        {options.map((option) => {
          const selected = accessPolicy === option.value;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setAccessPolicy(option.value);
                setError("");
                setSuccess("");
              }}
              aria-pressed={selected}
              className={`rounded-lg border p-3 text-left transition ${
                selected
                  ? "border-rose-700 bg-white ring-1 ring-rose-700"
                  : "border-slate-200 bg-white hover:border-slate-400"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-base ${
                    selected ? "text-rose-800" : "text-slate-500"
                  }`}
                >
                  {option.icon}
                </span>

                {selected && (
                  <span className="text-xs font-bold text-rose-800">
                    Selected
                  </span>
                )}
              </div>

              <span className="mt-2 block text-sm font-bold text-slate-900">
                {option.title}
              </span>

              <span className="mt-1 block text-xs leading-5 text-slate-500">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      {isPurchaseOnly && (
        <div className="mt-3 rounded-lg border border-rose-100 bg-white p-3">
          <label
            htmlFor={`video-price-${media.id}`}
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Set your video price
          </label>

          <div className="flex max-w-sm items-center overflow-hidden rounded-lg border border-slate-300 focus-within:border-rose-600">
            <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-600">
              KES
            </span>

            <input
              id={`video-price-${media.id}`}
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={priceKes}
              onChange={(event) => {
                setPriceKes(event.target.value);
                setError("");
                setSuccess("");
              }}
              placeholder="e.g. 200"
              className="w-full min-w-0 px-3 py-2.5 text-sm text-slate-900 outline-none"
            />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Fans will pay this amount once to unlock your video.
          </p>

          {!validPrice && (
            <p className="mt-2 text-xs font-medium text-red-600">
              Enter a whole-number price greater than zero.
            </p>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700"
        >
          {error}
        </p>
      )}

      {success && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-700"
        >
          ✓ {success}
        </p>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Changes apply to this video only.
        </p>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasChanges || !validPrice}
          className="inline-flex items-center justify-center rounded-lg bg-slate-950 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving
            ? "Saving..."
            : hasChanges
              ? "Save access settings"
              : "Settings saved"}
        </button>
      </div>
    </div>
  );
}

function CreatorMediaCard({
  media,
  onPublish,
  onUnpublish,
  onUpdateAccess,
  actionLoading,
}) {
  const duration = formatDuration(media.durationSeconds);

  const canPublish =
    media.status === "READY" &&
    media.moderationStatus === "APPROVED" &&
    media.publicationStatus === "DRAFT";

  const canUnpublish =
    media.status === "READY" &&
    media.moderationStatus === "APPROVED" &&
    media.publicationStatus === "PUBLISHED";

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md">
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={media.status} />
              <PublicationBadge status={media.publicationStatus} />
            </div>

            <h3 className="mt-2 break-words text-base font-bold text-slate-950">
              {media.title || "Untitled video"}
            </h3>

            {media.description && (
              <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm leading-5 text-slate-600">
                {media.description}
              </p>
            )}

            <p className="mt-2 text-xs text-slate-500">
              Added {formatDate(media.createdAt)}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 sm:min-w-36">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            <div>
              <p className="text-xs text-slate-500">Moderation</p>
              <p className="text-xs font-bold text-slate-800">
                {getModerationLabel(media.moderationStatus)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-4">
          {[
            ["File size", formatBytes(media.sizeBytes)],
            ["Duration", duration || "Processing"],
            [
              "Resolution",
              media.width && media.height
                ? `${media.width} × ${media.height}`
                : "Pending",
            ],
            [
              "Processed",
              media.processedSizeBytes
                ? formatBytes(media.processedSizeBytes)
                : "Pending",
            ],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {value}
              </p>
            </div>
          ))}
        </div>

        {media.status === "PROCESSING" && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-900">
              Video processing in progress
            </p>
            <p className="mt-1 text-xs leading-5 text-amber-800">
              We are preparing your video for review. It remains private
              during this stage.
            </p>
          </div>
        )}

        {media.status === "UPLOADING" && (
          <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-3">
            <p className="text-sm font-semibold text-sky-900">
              Upload confirmation pending
            </p>
            <p className="mt-1 text-xs text-sky-800">
              This video is awaiting upload completion.
            </p>
          </div>
        )}

        {media.status === "READY" &&
          media.moderationStatus === "PENDING" && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm font-semibold text-amber-900">
                Awaiting moderation
              </p>
              <p className="mt-1 text-xs text-amber-800">
                Your video is ready for review but cannot be published yet.
              </p>
            </div>
          )}

        {canPublish && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-sm font-semibold text-emerald-900">
              Your video has been approved!
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Choose its access settings below, then publish when ready.
            </p>
          </div>
        )}

        {media.status === "FAILED" && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-sm font-semibold text-red-900">
              Video processing failed
            </p>
            <p className="mt-1 text-xs text-red-800">
              This video is not available to fans. Contact support if the
              problem persists.
            </p>
          </div>
        )}

        {media.moderationStatus === "REJECTED" && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-sm font-semibold text-red-900">
              Video rejected during moderation
            </p>

            {media.rejectionReason && (
              <p className="mt-1 text-xs leading-5 text-red-800">
                Reason: {media.rejectionReason}
              </p>
            )}
          </div>
        )}

        <VideoAccessSettings media={media} onSave={onUpdateAccess} />

        {canPublish && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Ready to share?
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Publishing makes the video eligible for fan access.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onPublish(media)}
              disabled={actionLoading}
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-rose-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionLoading ? "Publishing..." : "Publish video"}
            </button>
          </div>
        )}

        {canUnpublish && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Your video is published
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Fans can access it according to its access policy.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onUnpublish(media)}
              disabled={actionLoading}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionLoading ? "Unpublishing..." : "Unpublish video"}
            </button>
          </div>
        )}

        {media.publishedAt && (
          <p className="mt-3 text-xs text-slate-500">
            Published {formatDate(media.publishedAt)}
          </p>
        )}
      </div>
    </article>
  );
}

function EmptyLibrary() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-800">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          className="h-6 w-6"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m10 9 5 3-5 3V9Z" />
        </svg>
      </div>

      <h3 className="mt-3 text-base font-bold text-slate-950">
        Your video library is empty
      </h3>

      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">
        Upload your first video to start building your creator library.
        Your videos will appear here as they move through processing
        and moderation.
      </p>

      <a
        href="#upload-video"
        className="mt-4 inline-flex rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-900"
      >
        Upload your first video
      </a>
    </div>
  );
}

export default function CreatorContentPage() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState(null);

  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState("idle");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [pendingMediaId, setPendingMediaId] = useState(null);
  const [uploadedMedia, setUploadedMedia] = useState(null);

  const [mediaItems, setMediaItems] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState("");

  const [actionMediaId, setActionMediaId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const refreshLibrary = useCallback(
    async (showLoading = false) => {
      if (showLoading) {
        setLibraryLoading(true);
      }

      try {
        const result = await getCreatorMedia();
        const fetchedMedia = result.media || [];

        setMediaItems(
          !uploadedMedia
            ? fetchedMedia
            : fetchedMedia.some(
                  (item) => item.id === uploadedMedia.id,
                )
              ? fetchedMedia
              : [uploadedMedia, ...fetchedMedia],
        );

        setLibraryError("");
      } catch (loadError) {
        setLibraryError(
          loadError.response?.data?.message ||
            "Could not load your creator library.",
        );
      } finally {
        setLibraryLoading(false);
      }
    },
    [uploadedMedia],
  );

  useEffect(() => {
    Promise.resolve().then(() => {
      refreshLibrary();
    });

    const interval = window.setInterval(() => {
      refreshLibrary();
    }, 5000);

    return () => {
      window.clearInterval(interval);
    };
  }, [refreshLibrary]);

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0] || null;

    setError("");
    setMessage("");
    setUploadStage("idle");

    if (!selectedFile) {
      setFile(null);
      return;
    }

    if (!ACCEPTED_VIDEO_TYPES.includes(selectedFile.type)) {
      setFile(null);
      setError("Please select an MP4 or WebM video.");
      return;
    }

    if (selectedFile.size > MAX_VIDEO_SIZE) {
      setFile(null);
      setError("Your video cannot exceed 200 MB.");
      return;
    }

    setFile(selectedFile);
  }

  async function verifyUploadedVideo(mediaId) {
    setError("");
    setUploadStage("verifying");
    setMessage("Confirming your upload...");

    try {
      const result = await completeVideoUpload(mediaId);
      const confirmedMedia = result.media;

      if (confirmedMedia) {
        setUploadedMedia(confirmedMedia);

        setMediaItems((currentItems) => [
          confirmedMedia,
          ...currentItems.filter(
            (item) => item.id !== confirmedMedia.id,
          ),
        ]);
      }

      setPendingMediaId(null);
      setUploadStage("complete");

      setMessage(
        "Upload complete! Your video is now processing in the background.",
      );

      setTitle("");
      setDescription("");
      setFile(null);
      setProgress(100);

      await refreshLibrary();
    } catch (uploadError) {
      setMessage("");

      setError(
        uploadError.response?.data?.message ||
          uploadError.message ||
          "Could not verify the uploaded video.",
      );

      setUploadStage("idle");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setMessage("");
    setUploadedMedia(null);

    if (!title.trim()) {
      setError("Please enter a video title.");
      return;
    }

    if (!file) {
      setError("Please select a video to upload.");
      return;
    }

    if (!ACCEPTED_VIDEO_TYPES.includes(file.type)) {
      setError("Only MP4 and WebM videos are supported.");
      return;
    }

    if (file.size > MAX_VIDEO_SIZE) {
      setError("Your video cannot exceed 200 MB.");
      return;
    }

    setUploading(true);
    setProgress(0);
    setUploadStage("preparing");

    try {
      setMessage("Preparing your secure upload...");

      const uploadSession = await createVideoUpload({
        title: title.trim(),
        description: description.trim(),
        mimeType: file.type,
        sizeBytes: file.size,
      });

      const mediaId = uploadSession.media.id;

      setPendingMediaId(mediaId);
      setUploadStage("uploading");
      setMessage("Uploading your video to secure storage...");

      await uploadVideoToStorage({
        uploadUrl: uploadSession.uploadUrl,
        file,
        requiredHeaders: uploadSession.requiredHeaders,
        onProgress: setProgress,
      });

      setProgress(100);

      await verifyUploadedVideo(mediaId);
    } catch (uploadError) {
      setMessage("");
      setUploadStage("idle");

      setError(
        uploadError.response?.data?.message ||
          uploadError.message ||
          "Video upload failed.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleVerifyAgain() {
    if (!pendingMediaId || uploading) return;

    setUploading(true);

    try {
      await verifyUploadedVideo(pendingMediaId);
    } finally {
      setUploading(false);
    }
  }

  async function handlePublicationAction(media, action) {
    if (actionMediaId) return;

    setActionMediaId(media.id);
    setActionError("");
    setActionMessage("");

    try {
      const result =
        action === "publish"
          ? await publishCreatorMedia(media.id)
          : await unpublishCreatorMedia(media.id);

      const updatedMedia = result.media;

      if (!updatedMedia) {
        throw new Error(
          "The server did not return the updated video.",
        );
      }

      setMediaItems((currentItems) =>
        currentItems.map((item) =>
          item.id === updatedMedia.id ? updatedMedia : item,
        ),
      );

      setUploadedMedia((currentMedia) =>
        currentMedia?.id === updatedMedia.id
          ? updatedMedia
          : currentMedia,
      );

      setActionMessage(
        result.message ||
          (action === "publish"
            ? "Your video has been published."
            : "Your video has been unpublished."),
      );
    } catch (publicationError) {
      setActionError(
        publicationError.response?.data?.message ||
          publicationError.message ||
          "Could not update video publication status.",
      );
    } finally {
      setActionMediaId(null);
    }
  }

  function handlePublish(media) {
    return handlePublicationAction(media, "publish");
  }

  function handleUnpublish(media) {
    const confirmed = window.confirm(
      "Are you sure you want to unpublish this video? Fans will no longer be able to access it through normal publication access.",
    );

    if (!confirmed) return;

    return handlePublicationAction(media, "unpublish");
  }

  async function handleUpdateAccess(media, payload) {
    const result = await updateCreatorMediaAccess(
      media.id,
      payload,
    );

    const updatedMedia = result.media;

    if (!updatedMedia) {
      throw new Error(
        "The server did not return the updated video.",
      );
    }

    setMediaItems((items) =>
      items.map((item) =>
        item.id === updatedMedia.id ? updatedMedia : item,
      ),
    );

    setUploadedMedia((current) =>
      current?.id === updatedMedia.id
        ? updatedMedia
        : current,
    );

    return updatedMedia;
  }

  const videoSize = file ? formatBytes(file.size) : "";

  const processingCount = mediaItems.filter(
    (media) =>
      media.status === "UPLOADING" ||
      media.status === "PROCESSING",
  ).length;

  const readyCount = mediaItems.filter(
    (media) =>
      media.status === "READY" &&
      media.moderationStatus === "APPROVED" &&
      media.publicationStatus === "DRAFT",
  ).length;

  const publishedCount = mediaItems.filter(
    (media) => media.publicationStatus === "PUBLISHED",
  ).length;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-10">
      {/* Creator Studio header */}
      <header className="relative overflow-hidden rounded-2xl bg-slate-950 px-5 py-6 text-white shadow-sm sm:px-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-rose-700/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-rose-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-300">
              Creator Studio
            </p>

            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Your content. Your stage.
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Upload videos, manage reviews, set your prices and control
              what your fans can watch.
            </p>
          </div>

          <a
            href="#upload-video"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-rose-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-rose-600"
          >
            <span className="text-lg leading-none">+</span>
            Upload a video
          </a>
        </div>

        <nav
          aria-label="Creator Studio navigation"
          className="relative mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4"
        >
          <a
            href="#upload-video"
            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            ↑ Upload
          </a>

          <a
            href="#video-library"
            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            ▣ My video library
          </a>
        </nav>
      </header>

      {/* Overview */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Total videos"
          value={mediaItems.length}
          description="In your library"
          icon="▣"
          tone="slate"
        />

        <StatCard
          label="Processing"
          value={processingCount}
          description="Being prepared"
          icon="◷"
          tone="amber"
        />

        <StatCard
          label="Ready to publish"
          value={readyCount}
          description="Approved videos"
          icon="✓"
          tone="emerald"
        />

        <StatCard
          label="Published"
          value={publishedCount}
          description="Currently published"
          icon="▶"
          tone="rose"
        />
      </section>

      {/* Upload section */}
      <section
        id="upload-video"
        className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]"
      >
        <form
          onSubmit={handleSubmit}
          className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-700">
              Create something new
            </p>

            <h2 className="mt-1.5 text-xl font-extrabold text-slate-950">
              Upload a video
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Add your video details and upload it securely.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="video-title"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Video title <span className="text-rose-600">*</span>
              </label>

              <input
                id="video-title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
                required
                disabled={uploading}
                placeholder="Give your video a title"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 outline-none transition focus:border-rose-600 focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100"
              />

              <p className="mt-1 text-right text-xs text-slate-400">
                {title.length}/100
              </p>
            </div>

            <div>
              <label
                htmlFor="video-description"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Description
              </label>

              <textarea
                id="video-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={2000}
                rows={3}
                disabled={uploading}
                placeholder="Tell your fans what this video is about..."
                className="w-full resize-y rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-5 text-slate-950 outline-none transition focus:border-rose-600 focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100"
              />

              <p className="mt-1 text-right text-xs text-slate-400">
                {description.length}/2000
              </p>
            </div>

            <div>
              <label
                htmlFor="video-file"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Video file <span className="text-rose-600">*</span>
              </label>

              <label
                htmlFor="video-file"
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
                  file
                    ? "border-emerald-300 bg-emerald-50"
                    : "border-slate-300 bg-slate-50 hover:border-rose-400 hover:bg-rose-50/40"
                } ${uploading ? "pointer-events-none opacity-60" : ""}`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-rose-700 shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="h-6 w-6"
                    aria-hidden="true"
                  >
                    <path d="M12 16V4m0 0L7 9m5-5 5 5" />
                    <path d="M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
                  </svg>
                </span>

                <span className="mt-3 text-sm font-bold text-slate-800">
                  {file ? "Video selected" : "Choose a video to upload"}
                </span>

                <span className="mt-1 max-w-full break-all text-xs text-slate-500">
                  {file
                    ? file.name
                    : "Click here to browse your device"}
                </span>

                {file && (
                  <span className="mt-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    {videoSize}
                  </span>
                )}
              </label>

              <input
                id="video-file"
                type="file"
                accept="video/mp4,video/webm"
                onChange={handleFileChange}
                disabled={uploading}
                className="sr-only"
              />

              <p className="mt-1.5 text-xs text-slate-500">
                MP4 or WebM · Maximum file size: 200 MB.
              </p>
            </div>
          </div>

          {uploading && (
            <div className="mt-5 space-y-3 rounded-lg border border-rose-100 bg-rose-50/70 p-3">
              <div className="grid grid-cols-3 gap-2">
                <UploadStep
                  number="1"
                  label="Prepare"
                  active={uploadStage === "preparing"}
                  complete={["uploading", "verifying", "complete"].includes(
                    uploadStage,
                  )}
                />

                <UploadStep
                  number="2"
                  label="Upload"
                  active={uploadStage === "uploading"}
                  complete={["verifying", "complete"].includes(
                    uploadStage,
                  )}
                />

                <UploadStep
                  number="3"
                  label="Confirm"
                  active={uploadStage === "verifying"}
                  complete={uploadStage === "complete"}
                />
              </div>

              {uploadStage === "uploading" && (
                <div>
                  <div className="mb-1.5 flex justify-between text-xs font-semibold">
                    <span className="text-slate-700">
                      Upload progress
                    </span>
                    <span className="text-rose-800">{progress}%</span>
                  </div>

                  <div
                    className="h-2 overflow-hidden rounded-full bg-rose-100"
                    role="progressbar"
                    aria-label="Video upload progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                  >
                    <div
                      className="h-full rounded-full bg-rose-700 transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <p className="text-xs font-medium text-rose-900">
                {message}
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {message && !uploading && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={uploading || Boolean(pendingMediaId)}
            className="mt-5 flex w-full items-center justify-center rounded-lg bg-rose-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-rose-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? "Please wait..." : "Upload video"}
          </button>

          {pendingMediaId && !uploading && (
            <button
              type="button"
              onClick={handleVerifyAgain}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Verify uploaded video
            </button>
          )}
        </form>

        {/* Upload guidance */}
        <aside className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-950">
              Your publishing journey
            </h3>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Four simple steps before your video reaches fans.
            </p>

            <div className="mt-4 space-y-3">
              {[
                {
                  number: "01",
                  title: "Upload",
                  detail: "Send your video to secure storage.",
                },
                {
                  number: "02",
                  title: "Processing",
                  detail: "Prepare your video for playback.",
                },
                {
                  number: "03",
                  title: "Moderation",
                  detail: "Your video is reviewed for approval.",
                },
                {
                  number: "04",
                  title: "Publish",
                  detail: "Choose when approved content goes live.",
                },
              ].map((step) => (
                <div key={step.number} className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-xs font-extrabold text-rose-800">
                    {step.number}
                  </span>

                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">
                      {step.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                ✓
              </span>

              <h3 className="text-sm font-bold text-emerald-950">
                Private by default
              </h3>
            </div>

            <p className="mt-2 text-xs leading-5 text-emerald-900">
              Your videos remain in private storage. Fans cannot access
              them until the required moderation, publication and access
              checks are satisfied.
            </p>
          </div>

          <div className="rounded-xl border border-rose-100 bg-white p-4">
            <h3 className="text-sm font-bold text-slate-900">
              Earn from your content
            </h3>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Choose free access, subscription access or a one-time price
              for each video in your library.
            </p>

            <a
              href="#video-library"
              className="mt-3 inline-flex text-xs font-bold text-rose-800 hover:text-rose-950"
            >
              Manage video pricing →
            </a>
          </div>
        </aside>
      </section>

      {/* Video library */}
      <section id="video-library" className="scroll-mt-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-700">
              Manage your content
            </p>

            <h2 className="mt-1 text-xl font-extrabold text-slate-950">
              Your video library
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Manage uploads, access settings and publication.
            </p>
          </div>

          <button
            type="button"
            onClick={() => refreshLibrary(true)}
            disabled={libraryLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M20 7v5h-5M4 17v-5h5" />
              <path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2" />
            </svg>

            {libraryLoading ? "Refreshing..." : "Refresh library"}
          </button>
        </div>

        {processingCount > 0 && (
          <div className="flex flex-col gap-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold text-amber-900">
              {processingCount} video
              {processingCount === 1 ? "" : "s"} still processing
            </p>

            <p className="text-xs text-amber-800">
              Your library refreshes automatically.
            </p>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {actionError}
          </div>
        )}

        {actionMessage && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          >
            {actionMessage}
          </div>
        )}

        {libraryError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {libraryError}
          </div>
        )}

        {libraryLoading && mediaItems.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-rose-700" />

            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading your video library...
            </p>
          </div>
        )}

        {!libraryLoading &&
          mediaItems.length === 0 &&
          !libraryError && <EmptyLibrary />}

        {mediaItems.length > 0 && (
          <div className="space-y-3">
            {mediaItems.map((media) => (
              <CreatorMediaCard
                key={media.id}
                media={media}
                onPublish={handlePublish}
                onUnpublish={handleUnpublish}
                onUpdateAccess={handleUpdateAccess}
                actionLoading={actionMediaId === media.id}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
