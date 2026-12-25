/**
 * OrganMembership.js
 * Mesh nào thuộc hồ sơ cơ quan nào. Lưỡi, hầu, răng, tuyến nước bọt và ống mật có hồ sơ riêng nhưng mesh của
 * chúng nằm trong nhóm vùng miệng và nhóm túi mật, nên không thể chỉ so `organId`.
 */
const ORAL_PARTS = {
  pharynx: ['pharynx'],
  tongue: ['tongue', 'palate'],
  teeth_and_jaw: ['teeth', 'mandible', 'maxilla', 'gingiva'],
  salivary_glands: ['salivary_glands']
};

export const isOralRecord = (recordId) => recordId === 'oral_cavity' || recordId in ORAL_PARTS;

/** @param {string} recordId id trong organs.json */
export function belongsToRecord({ userData }, recordId) {
  const { organId, oralSubPart, wallLayerId } = userData;
  if (ORAL_PARTS[recordId]) return organId === 'oral_cavity' && ORAL_PARTS[recordId].includes(oralSubPart);
  if (recordId === 'bile_duct') return Boolean(wallLayerId && wallLayerId.startsWith('bile_'));
  if (recordId === 'gallbladder_tree') return organId === 'gallbladder_tree' || organId === 'bile_duct';
  return organId === recordId;
}
