function sameId(left, right) {
  if (left == null || right == null) return false;
  return String(left._id ?? left) === String(right._id ?? right);
}

export function canReadPatient(user, patient) {
  if (!user || !patient) return false;
  if (user.role === "admin") return true;
  if (user.role === "doctor") return sameId(patient.assignedDoctorId, user.id);
  if (user.role === "nurse") {
    return (patient.assignedNurseIds || []).some((id) => sameId(id, user.id));
  }
  return false;
}

export function canEditPatient(user, patient) {
  if (!user || !patient) return false;
  return user.role === "admin" ||
    (user.role === "doctor" && sameId(patient.assignedDoctorId, user.id));
}

export function canManageSession(user, patient) {
  return Boolean(
    user &&
    ["doctor", "nurse"].includes(user.role) &&
    canReadPatient(user, patient),
  );
}
