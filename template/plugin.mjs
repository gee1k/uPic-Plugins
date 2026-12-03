/**
 * Example uPic uploader plugin.
 * Replace the request and response handling with your storage provider's API.
 */
import { field, jsonResponse, resultURL, secret, validateFile } from '@upic/plugin-sdk';

/**
 * Build the multipart upload request executed by uPic.
 * @param {import('@upic/plugin-sdk').UPicContext} ctx Upload metadata and user configuration.
 * @returns {import('@upic/plugin-sdk').UPicPreparedUpload} Request plan (may contain secrets; do not log).
 */
export function prepareUpload(ctx) {
  validateFile(ctx);
  return {
    url: resultURL(field(ctx, 'endpoint')),
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret(ctx, 'token')}`,
    },
    body: {
      kind: 'multipart',
      fileField: 'file',
      fields: {},
    },
    idempotent: false,
  };
}

/**
 * Parse the provider's JSON response (`{ url, id }`) into a confirmed public HTTPS link.
 * @param {import('@upic/plugin-sdk').UPicFinishContext} ctx Original upload context and HTTP response.
 * @returns {import('@upic/plugin-sdk').UPicResult} Public HTTPS URL and optional remote object identifier.
 */
export function finishUpload(ctx) {
  const data = jsonResponse(ctx.response);
  /** @type {import('@upic/plugin-sdk').UPicResult} */
  const result = { url: resultURL(data.url) };
  if (typeof data.id === 'string' && data.id) {
    result.remoteID = data.id;
  }
  return result;
}
