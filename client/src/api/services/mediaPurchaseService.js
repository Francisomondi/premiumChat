import axiosInstance from "../axiosInstance";

export async function createMediaPurchaseReservation({
  mediaId,
  clientRequestId,
}) {
  const response = await axiosInstance.post(
    `/media-purchases/${encodeURIComponent(mediaId)}`,
    { clientRequestId },
  );

  return response.data;
}

export async function initiateMediaPurchaseMpesaPayment({
  mediaPurchaseId,
  phoneNumber,
}) {
  const response = await axiosInstance.post(
    `/payments/media-purchases/${encodeURIComponent(mediaPurchaseId)}/initiate`,
    { phoneNumber },
  );

  return response.data;
}