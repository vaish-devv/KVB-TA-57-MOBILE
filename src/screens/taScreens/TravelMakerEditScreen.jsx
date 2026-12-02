import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Platform,
  Alert,
  ActivityIndicator,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
} from "react-native";
import { Fonts } from "../../styles/Fonts";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { Formik } from "formik";
import DateTimePicker from "@react-native-community/datetimepicker";
import { moderateScale, verticalScale, horizontalScale } from "../../styles/Metrics";
import * as WebBrowser from "expo-web-browser";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as ImagePicker from "expo-image-picker";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import ToastMessage from "../../TaComponents/toast/ToastMessage";
import FileDisplaySection from "../../TaComponents/cards/FileDisplaySection";
import * as create_styles from "../../styles/StyleSheet";
import {
  useLazyTourDataGetQuery,
  useLazyGetApprovalFlowQuery,
  useLazyEmployeeListQuery,
  useLazyBranchListQuery,
  useTourApproveMutation,
  useTourRejectMutation,
  useTourReturnMutation,
  useTourForwardMutation,
  useTourCancelMutation,
  apiSlice,
  useLazyTourReasonListQuery,
  useLazyTravelMakerSummaryQuery,
} from "../../redux/rtk_query/apiSlice";
import {
  updateField,
  resetForm,
  setIsApprovalFlowLoading,
  setApprovalFlow,
} from "../../redux/slices/travelMakerFormSlice";
import { clearDropdownData } from "../../redux/slices/Dropdowns";
import { getCustomColors } from "../../styles/CustomColors";
import { Environment } from "../../environment/Environment";
import { uploadMultipart } from "../../utilities/upload";
import CustomActionSheetPicker from "../../TaComponents/pickers/ActionSheetPicker";
import { pickDocuments } from "../../utilities/filePicker";

const formatDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  const day = d.getDate()?.toString().padStart(2, "0");
  const month = d.toLocaleString("default", { month: "short" });
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

const formatDateTime = (date) => {
  if (!date) return null;
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.0`;
};

const formatDateAtNoon = (date) => {
  if (!date) return null;

  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 12:00:00.0`;
};

const diffInDays = (start, end) => {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  const startOnly = new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const endOnly = new Date(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((endOnly - startOnly) / (1000 * 60 * 60 * 24));
};

const isValidId = (v) =>
  v !== undefined && v !== null && v !== "" && v !== "undefined" && v !== "null";

const parseDateString = (dateString) => {
  if (!dateString) return null;
  if (dateString instanceof Date && !isNaN(dateString.getTime())) {
    return dateString;
  }
  const parsed = new Date(dateString);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }
  if (typeof dateString === "string" && dateString.includes("-")) {
    const parts = dateString.split("-");
    if (parts.length === 3) {
      const monthMap = {
        jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
        jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
      };
      const mStr = parts[1].toLowerCase().slice(0, 3);
      if (monthMap[mStr] !== undefined) {
        const d = new Date(Number(parts[2]), monthMap[mStr], Number(parts[0]));
        if (!isNaN(d.getTime())) return d;
      }
      if (parts[0].length === 4) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (!isNaN(d.getTime())) return d;
      } else {
        const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        if (!isNaN(d.getTime())) return d;
      }
    }
  }
  return null;
};

const safeSearchText = (text) => {
  if (typeof text === "string") return text;
  if (text == null) return "";
  if (typeof text === "object") {
    if (text.nativeEvent && typeof text.nativeEvent.text === "string") {
      return text.nativeEvent.text;
    }
    if (typeof text.text === "string") return text.text;
    if (typeof text.value === "string") return text.value;
    try {
      const str = JSON.stringify(text);
      if (str && str !== "{}") return str;
    } catch (_) { /* ignore */ }
    return "";
  }
  return String(text);
};

const formatCodeAndName = (code, name) => {
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanCode = code != null ? String(code).trim() : "";
  if (!cleanName) return cleanCode ? `(${cleanCode})` : "";
  if (!cleanCode) return cleanName;
  const escapedCode = cleanCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const codePrefixRegex = new RegExp(
    `^(\\(\\s*${escapedCode}\\s*\\)|${escapedCode}(\\s*-\\s*|\\s+))`,
    "i"
  );
  if (codePrefixRegex.test(cleanName)) {
    return cleanName;
  }
  return `(${cleanCode}) ${cleanName}`;
};

const normalizePerson = (raw) => {
  if (!raw) return null;
  if (typeof raw === "number" || typeof raw === "string") {
    return isValidId(raw)
      ? {
          id: typeof raw === "number" ? raw : null,
          code: "",
          full_name: typeof raw === "string" ? raw : "",
        }
      : null;
  }
  const id = raw.id ?? raw.employee_id ?? raw.emp_id ?? null;
  const fullName =
    raw.full_name ??
    raw.name ??
    raw.employe_name ??
    raw.employee_name ??
    raw.approvedby ??
    "";
  if (!isValidId(id) && !fullName) return null;
  return {
    id: id || null,
    code: raw.code ?? raw.emp_code ?? raw.approver_code ?? "",
    full_name: fullName,
  };
};

const normalizeBranch = (raw) => {
  if (!raw) return null;
  if (typeof raw === "number" || typeof raw === "string") {
    return isValidId(raw)
      ? {
          id: typeof raw === "number" ? raw : null,
          code: "",
          name: typeof raw === "string" ? raw : "",
        }
      : null;
  }
  const id = raw.id ?? raw.branch_id ?? null;
  const name = raw.name ?? raw.branch_name ?? raw.branch ?? "";
  if (!isValidId(id) && !name) return null;
  return {
    id: id || null,
    code: raw.code ?? raw.branch_code ?? "",
    name,
  };
};

const buildTourFormPayload = (data) => {
  if (!data) return {};

  const startDateISO = parseDateString(data.startdate || data.startDate)?.toISOString();
  const endDateISO = parseDateString(data.enddate || data.endDate)?.toISOString();
  const reqDateISO =
    parseDateString(data.requestdate || data.requestDate)?.toISOString() || new Date().toISOString();

  const permittedByNormalized =
    normalizePerson(data.permitted_by_data) ||
    normalizePerson(data.permittedby) || {
      id: data.permittedby_id,
      code: data.permittedby_code || "",
      full_name: typeof data.permittedby === "string" ? data.permittedby : data.permitted_by || "",
    };

  const approverNormalized =
    normalizePerson(data.approver_data) ||
    normalizePerson(data.approver_branch_data) ||
    normalizePerson(data.approval) || {
      id: data.approver_id || data.approvedby_id,
      code: data.approver_code || "",
      full_name:
        typeof data.approvedby === "string"
          ? data.approvedby
          : typeof data.approval === "string"
          ? data.approval
          : data.approver_name || "",
    };

  const branchNormalized =
    normalizeBranch(data.branch_data_maker) ||
    normalizeBranch(data.empbranchgid) ||
    normalizeBranch(data.branch_data) || {
      id: data.empbranchgid || data.branch_id || data.branchid,
      code: data.branch_code || "",
      name:
        data.branch_name ||
        (typeof data.branch === "string" ? data.branch : "") ||
        "",
    };

  const rawReason = data.reason_data || data.reason;
  const reasonNormalized =
    typeof rawReason === "object" && rawReason !== null
      ? { id: rawReason.id, name: rawReason.name || rawReason.text || "" }
      : typeof rawReason === "string" && rawReason.trim() !== ""
      ? { id: data.reason_id || null, name: rawReason.trim() }
      : { id: data.reason_id, name: data.reason_name || data.reason || "" };

  const rawDetails = Array.isArray(data.detail)
    ? data.detail
    : Array.isArray(data.details)
    ? data.details
    : [];

  return {
    id: data.id || data.tourid || data.tour_id || data.tourgid,
    tourNo: data.requestno || data.tourNo || data.reqtourno || data.id,
    requestDate: reqDateISO,
    empName: data.employee_name || data.empName || "",
    empCode: data.employee_code || data.empCode || "",
    empDesign: data.empdesignation || data.empDesign || "",
    empGrade: data.empgrade || data.empGrade || "",
    reason: reasonNormalized,
    startDate: startDateISO,
    endDate: endDateISO,
    durationDays: data.durationdays ?? data.durationDays ?? diffInDays(startDateISO, endDateISO),
    remarks: data.ordernoremarks || data.remarks || "",
    permittedby: permittedByNormalized,
    empbranchgid: branchNormalized,
    approval: approverNormalized,
    transfer_on_promotion: data.transfer_on_promotion?.toString() || "0",
    quantum_of_funds: data.quantum_of_funds || "",
    opening_balance: data.opening_balance || "",
    debit_branch: data.debit_branch || "",
    approverRemarks: data.approver_comment || data.approverRemarks || "",
    details: rawDetails.map((item) => ({
      ...item,
      detailStartDate: parseDateString(item.startdate || item.detailStartDate)?.toISOString(),
      detailEndDate: parseDateString(item.enddate || item.detailEndDate)?.toISOString(),
      startingpoint: item.startingpoint || "",
      placeofvisit: item.placeofvisit || "",
      purposeofvisit: item.purposeofvisit || "",
    })),
  };
};

const TravelMakerEditScreen = ({ route, navigation }) => {
  const tourDataParams = route?.params?.tourDataParams;
  const from = route?.params?.from || "MAKER";
  const isViewMode = from === "VIEW" || from === "View";
  const rawTourId =
    route?.params?.tour_id ||
    route?.params?.tourId ||
    route?.params?.id ||
    tourDataParams?.tour_id ||
    tourDataParams?.tourgid ||
    tourDataParams?.tourid ||
    tourDataParams?.id;
  const [tour_id, setTourId] = useState(rawTourId);
const Id = route?.params?.id 
console.log("Tour ID:", tour_id, "From:", from, "ID:", Id);

  const isMaker = from === "MAKER";
  const [isChecker, setIsChecker] = useState(from === "CHECKER");
  console.log("isMaker:", isMaker, "isChecker:", isChecker, "from:", from);
  const [isCancelMaker, setIsCancelMaker] = useState(from === "CANCEL_MAKER");

  const dispatch = useDispatch();
  const isDark = useSelector((state) => state.theme.isDark);
  const CustomColors = getCustomColors(isDark);
  const styles = create_styles.create_styles(isDark);
  const screenStyles = useMemo(
    () =>
      StyleSheet.create({
        container: {
          flex: 1,
          backgroundColor: isDark ? CustomColors.screenBackground : "#f8fafc",
          paddingHorizontal: horizontalScale(14),
          paddingTop: verticalScale(10),
        },
        sectionCard: {
          backgroundColor: isDark ? "#1e293b" : "#ffffff",
          borderRadius: moderateScale(14),
          padding: moderateScale(16),
          marginBottom: verticalScale(14),
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#e2e8f0",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.05,
          shadowRadius: 6,
          elevation: 2,
        },
        sectionHeaderWrap: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: verticalScale(10),
          marginBottom: verticalScale(14),
          borderBottomWidth: 1,
          borderBottomColor: isDark ? "#334155" : "#f1f5f9",
        },
        sectionHeaderLeft: {
          flexDirection: "row",
          alignItems: "center",
        },
        sectionIconBadge: {
          width: moderateScale(30),
          height: moderateScale(30),
          borderRadius: moderateScale(8),
          backgroundColor: `${CustomColors.appThemeColor}18`,
          alignItems: "center",
          justifyContent: "center",
          marginRight: horizontalScale(8),
        },
        sectionHeaderTitle: {
          fontSize: moderateScale(15),
          fontFamily: Fonts.bold,
          color: CustomColors.textDark || "#0f172a",
        },
        infoGridRow: {
          flexDirection: "row",
          gap: horizontalScale(10),
          marginBottom: verticalScale(10),
        },
        dateColumn: {
          flex: 1,
        },
        infoTile: {
          flex: 1,
          backgroundColor: isDark ? "#0f172a" : "#f8fafc",
          borderRadius: moderateScale(10),
          paddingHorizontal: horizontalScale(12),
          paddingVertical: verticalScale(10),
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#e2e8f0",
        },
        infoTileLabel: {
          fontSize: moderateScale(10),
          fontFamily: Fonts.medium,
          color: isDark ? "#94a3b8" : "#64748b",
          textTransform: "uppercase",
          letterSpacing: 0.5,
          marginBottom: verticalScale(4),
        },
        infoTileValueWrap: {
          flexDirection: "row",
          alignItems: "center",
          gap: horizontalScale(6),
        },
        infoTileValueHighlight: {
          fontSize: moderateScale(15),
          fontFamily: Fonts.bold,
          color: CustomColors.appThemeColor,
        },
        infoTileValue: {
          fontSize: moderateScale(13),
          fontFamily: Fonts.semiBold,
          color: CustomColors.textDark || "#1e293b",
        },
        empProfileCard: {
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: isDark ? "#0f172a" : "#f1f5f9",
          borderRadius: moderateScale(12),
          padding: moderateScale(12),
          marginBottom: verticalScale(12),
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#e2e8f0",
        },
        empAvatarWrap: {
          width: moderateScale(42),
          height: moderateScale(42),
          borderRadius: moderateScale(21),
          backgroundColor: `${CustomColors.appThemeColor}20`,
          alignItems: "center",
          justifyContent: "center",
        },
        empNameText: {
          fontSize: moderateScale(14),
          fontFamily: Fonts.bold,
          color: CustomColors.textDark || "#0f172a",
          marginBottom: verticalScale(2),
        },
        empCodeBadge: {
          fontSize: moderateScale(11),
          fontFamily: Fonts.medium,
          color: CustomColors.appThemeColor,
        },
        fieldGroup: {
          marginBottom: verticalScale(12),
        },
        fieldLabel: {
          fontSize: moderateScale(12),
          fontFamily: Fonts.semiBold,
          color: CustomColors.textDark || "#334155",
          marginBottom: verticalScale(6),
        },
        mandatory: {
          color: "#ef4444",
        },
        fieldInput: {
          backgroundColor: isDark ? "#0f172a" : "#ffffff",
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#cbd5e1",
          borderRadius: moderateScale(10),
          paddingHorizontal: horizontalScale(14),
          paddingVertical: verticalScale(11),
          fontSize: moderateScale(13),
          color: CustomColors.textDark || "#0f172a",
        },
        fieldInputDisabled: {
          backgroundColor: isDark ? "#111827" : "#f1f5f9",
        },
        fieldPicker: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: isDark ? "#0f172a" : "#ffffff",
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#cbd5e1",
          borderRadius: moderateScale(10),
          paddingHorizontal: horizontalScale(14),
          paddingVertical: verticalScale(12),
        },
        fieldPickerText: {
          flex: 1,
          fontSize: moderateScale(13),
          fontFamily: Fonts.medium,
          color: CustomColors.textDark || "#0f172a",
        },
        fieldPickerPlaceholder: {
          flex: 1,
          fontSize: moderateScale(13),
          fontFamily: Fonts.regular,
          color: isDark ? "#64748b" : "#94a3b8",
        },
        errorBorder: {
          borderColor: "#ef4444",
          backgroundColor: isDark ? "#450a0a" : "#fef2f2",
        },
        durationBadgeWrap: {
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "flex-start",
          backgroundColor: `${CustomColors.appThemeColor}12`,
          paddingHorizontal: horizontalScale(12),
          paddingVertical: verticalScale(8),
          borderRadius: moderateScale(8),
          marginVertical: verticalScale(10),
        },
        durationBadgeText: {
          fontSize: moderateScale(12),
          fontFamily: Fonts.medium,
          color: CustomColors.appThemeColor,
          marginLeft: horizontalScale(6),
        },
        itineraryLegCard: {
          backgroundColor: isDark ? "#0f172a" : "#f8fafc",
          borderRadius: moderateScale(12),
          padding: moderateScale(14),
          marginBottom: verticalScale(14),
          borderWidth: 1,
          borderColor: isDark ? "#334155" : "#e2e8f0",
        },
        itineraryLegHeader: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: verticalScale(10),
          paddingBottom: verticalScale(6),
          borderBottomWidth: 1,
          borderBottomColor: isDark ? "#334155" : "#e2e8f0",
        },
        legBadge: {
          backgroundColor: `${CustomColors.appThemeColor}20`,
          paddingHorizontal: horizontalScale(10),
          paddingVertical: verticalScale(3),
          borderRadius: moderateScale(6),
        },
        legBadgeText: {
          fontSize: moderateScale(11),
          fontFamily: Fonts.bold,
          color: CustomColors.appThemeColor,
        },
        deleteLegBtn: {
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: horizontalScale(8),
          paddingVertical: verticalScale(3),
          borderRadius: moderateScale(6),
          backgroundColor: isDark ? "#450a0a" : "#fef2f2",
        },
        deleteLegText: {
          fontSize: moderateScale(11),
          fontFamily: Fonts.semiBold,
          color: "#ef4444",
          marginLeft: horizontalScale(4),
        },
        fileActionRow: {
          flexDirection: "row",
          gap: horizontalScale(10),
          marginBottom: verticalScale(12),
        },
        fileActionBtn: {
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: CustomColors.appThemeColor,
          paddingVertical: verticalScale(11),
          borderRadius: moderateScale(10),
          elevation: 1,
        },
        fileActionBtnCamera: {
          backgroundColor: "#059669",
        },
        fileActionText: {
          fontSize: moderateScale(13),
          fontFamily: Fonts.bold,
          color: "#ffffff",
          marginLeft: horizontalScale(6),
        },
        attachmentActionBtn: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: CustomColors.appThemeColor,
          borderRadius: moderateScale(10),
          paddingVertical: verticalScale(11),
          marginTop: verticalScale(6),
        },
        attachmentActionText: {
          color: CustomColors.appThemeColor,
          fontSize: moderateScale(13),
          fontFamily: Fonts.semiBold,
          marginLeft: horizontalScale(6),
        },
        submitBar: {
          paddingHorizontal: horizontalScale(16),
          paddingVertical: verticalScale(12),
          backgroundColor: isDark ? "#0f172a" : "#ffffff",
          borderTopWidth: 1,
          borderTopColor: isDark ? "#334155" : "#e2e8f0",
          elevation: 6,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.08,
          shadowRadius: 4,
        },
        submitBtn: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: CustomColors.appThemeColor,
          paddingVertical: verticalScale(14),
          borderRadius: moderateScale(12),
          elevation: 2,
        },
        submitBtnDisabled: {
          backgroundColor: isDark ? "#475569" : "#94a3b8",
        },
        submitBtnText: {
          fontSize: moderateScale(16),
          fontFamily: Fonts.bold,
          color: "#ffffff",
          marginLeft: horizontalScale(6),
        },
      }),
    [isDark, CustomColors]
  );

  const [files, setFiles] = useState([]);
  const [isApprovalModalVisible, setIsApprovalModalVisible] = useState(false);
  const [isAttachmentModalVisible, setIsAttachmentModalVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditable, setIsEditable] = useState(!isViewMode);

  // Date Picker state
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [dateTargetField, setDateTargetField] = useState(null);
  const [activeDetailIndex, setActiveDetailIndex] = useState(null);

  // Action Sheet Pickers state
  const [isPermittedByPickerVisible, setIsPermittedByPickerVisible] = useState(false);
  const [permittedByList, setPermittedByList] = useState([]);
  const [permittedByPage, setPermittedByPage] = useState(1);
  const [hasMorePermittedBy, setHasMorePermittedBy] = useState(true);
  const [isPermittedByLoading, setIsPermittedByLoading] = useState(false);
  const [isPermittedByLoadingMore, setIsPermittedByLoadingMore] = useState(false);
  const [isPermittedBySearchPending, setIsPermittedBySearchPending] = useState(false);
  const [permittedBySearch, setPermittedBySearch] = useState("");
  const [isBranchPickerVisible, setIsBranchPickerVisible] = useState(false);
  const [branchList, setBranchList] = useState([]);
  const [branchPage, setBranchPage] = useState(1);
  const [hasMoreBranches, setHasMoreBranches] = useState(true);
  const [isBranchLoading, setIsBranchLoading] = useState(false);
  const [isBranchLoadingMore, setIsBranchLoadingMore] = useState(false);
  const [branchSearch, setBranchSearch] = useState("");
  const [isBranchSearchPending, setIsBranchSearchPending] = useState(false);
  const [isApproverPickerVisible, setIsApproverPickerVisible] = useState(false);
  const [approverList, setApproverList] = useState([]);
  const [approverPage, setApproverPage] = useState(1);
  const [hasMoreApprovers, setHasMoreApprovers] = useState(true);
  const [isApproverLoading, setIsApproverLoading] = useState(false);
  const [isApproverLoadingMore, setIsApproverLoadingMore] = useState(false);
  const [approverSearch, setApproverSearch] = useState("");
  const [isApproverSearchPending, setIsApproverSearchPending] = useState(false);
  const [approverBranchId, setApproverBranchId] = useState(null);
  const [isReasonPickerVisible, setIsReasonPickerVisible] = useState(false);
  const [reasonList, setReasonList] = useState([]);
  const [reasonPage, setReasonPage] = useState(1);
  const [hasMoreReasons, setHasMoreReasons] = useState(true);
  const [isReasonLoading, setIsReasonLoading] = useState(false);
  const [isReasonLoadingMore, setIsReasonLoadingMore] = useState(false);
  const [reasonSearch, setReasonSearch] = useState("");
  const [isReasonSearchPending, setIsReasonSearchPending] = useState(false);

  const [triggerReason] = useLazyTourReasonListQuery();

 
  // RTK Query hooks
  const [triggerApprovalFlow] = useLazyGetApprovalFlowQuery();
  const [triggerTourDataGet, { data: tourData }] =
    useLazyTourDataGetQuery();
  const [triggerMakerSummary] = useLazyTravelMakerSummaryQuery();
  const [triggerEmployeeList] = useLazyEmployeeListQuery();
  const [triggerBranchList] = useLazyBranchListQuery();

  const reasonSearchTimeoutRef = useRef(null);
  const permittedBySearchTimeoutRef = useRef(null);
  const branchSearchTimeoutRef = useRef(null);
  const approverSearchTimeoutRef = useRef(null);
  const pickerRequestIdsRef = useRef({
    permittedBy: 0,
    branch: 0,
    approver: 0,
    reason: 0,
  });
  const pickerLoadMoreLocksRef = useRef({
    permittedBy: false,
    branch: false,
    approver: false,
    reason: false,
  });
  const pickerRequestHandlesRef = useRef({});

  const getPickerErrorMessage = (error, fallback) => {
    const message = error?.data?.message || error?.data?.detail;
    if (message) return message;
    return typeof error?.status === "number"
      ? `${fallback} (HTTP ${error.status})`
      : fallback;
  };

  // Approver Mutations
  const [triggerTourApprove] = useTourApproveMutation();
  const [triggerTourReject] = useTourRejectMutation();
  const [triggerTourReturn] = useTourReturnMutation();
  const [triggerTourForward] = useTourForwardMutation();
  const [triggerTourCancel] = useTourCancelMutation();

  const scrollViewRef = useRef(null);

  const authToken = useSelector((s) => s.auth.user?.token);
  const csrfToken = useSelector((s) => s.auth.csrfToken);
  const csrfCookie = useSelector((s) => s.auth.csrfCookie);

  const travelForm = useSelector((state) => state.travelMakerFormSlice);
  const { approvalFlow, isApprovalFlowLoading } = useSelector(
    (state) => state.travelMakerFormSlice
  );

  const modalstyles = StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: CustomColors.backgroundtransparent,
    },
    modalContent: {
      backgroundColor: CustomColors.modal_background,
      borderRadius: moderateScale(15),
      padding: moderateScale(20),
      width: "92%",
      maxHeight: "85%",
      elevation: 10,
    },
    modalHeaderIcon: { alignItems: "flex-end" },
    modalTitle: {
      fontSize: moderateScale(18),
      fontFamily: Fonts.bold,
      color: CustomColors.appThemeColor,
      marginBottom: verticalScale(15),
      textAlign: "center",
    },
    statusBadge: {
      paddingVertical: verticalScale(6),
      paddingHorizontal: horizontalScale(12),
      borderRadius: moderateScale(6),
      marginBottom: verticalScale(8),
      alignItems: "center",
      backgroundColor: CustomColors.appThemeColor,
    },
    statusBadgeText: { fontSize: moderateScale(13), color: CustomColors.white },
    approvalStepCard: {
      backgroundColor: CustomColors.backgroundGray,
      borderRadius: moderateScale(8),
      padding: moderateScale(12),
      marginBottom: verticalScale(10),
      borderWidth: 1,
      borderColor: CustomColors.borderLight,
    },
    cardLabel: {
      fontSize: moderateScale(13),
      fontFamily: Fonts.regular,
      color: CustomColors.textDarkGray,
      marginBottom: verticalScale(4),
    },
    noDataText: {
      fontSize: moderateScale(15),
      color: CustomColors.textGray,
      textAlign: "center",
      marginVertical: 20,
    },
    attachmentBtn: {
      backgroundColor: CustomColors.appThemeColor || "#2e7d32",
      paddingVertical: verticalScale(10),
      paddingHorizontal: horizontalScale(15),
      borderRadius: moderateScale(8),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginVertical: verticalScale(10),
    },
    attachmentBtnText: {
      color: CustomColors.white,
      fontFamily: Fonts.bold,
      fontSize: moderateScale(14),
      marginLeft: horizontalScale(6),
    },
    pickFileBtn: {
      flex: 1,
      flexDirection: "row",
      backgroundColor: CustomColors.appThemeColor,
      paddingVertical: verticalScale(10),
      paddingHorizontal: horizontalScale(10),
      borderRadius: moderateScale(8),
      alignItems: "center",
      justifyContent: "center",
      marginRight: horizontalScale(6),
    },
    cameraBtn: {
      flex: 1,
      flexDirection: "row",
      backgroundColor: "#2e7d32",
      paddingVertical: verticalScale(10),
      paddingHorizontal: horizontalScale(10),
      borderRadius: moderateScale(8),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: horizontalScale(6),
    },
    btnText: {
      color: CustomColors.white,
      fontFamily: Fonts.bold,
      fontSize: moderateScale(13),
      marginLeft: horizontalScale(6),
    },
    // Alignment Fix for 4 Action Buttons
    checkerBtnContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: horizontalScale(8),
      marginTop: verticalScale(8),
    },
    actionBtn: {
      width: "48%",
      paddingVertical: verticalScale(12),
      borderRadius: moderateScale(8),
      alignItems: "center",
      justifyContent: "center",
      marginBottom: verticalScale(8),
    },
    approveBtn: { backgroundColor: "#2e7d32" },
    rejectBtn: { backgroundColor: "#d32f2f" },
    returnBtn: { backgroundColor: "#f57c00" },
    forwardBtn: { backgroundColor: "#0288d1" },
    btnLabel: {
      color: CustomColors.white,
      fontFamily: Fonts.bold,
      fontSize: moderateScale(13),
    },
  });

  const HeaderRight = useCallback(
    () => (
      <View style={{ marginRight: horizontalScale(4) }}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={async () => {
            setIsApprovalModalVisible(true);
            dispatch(setApprovalFlow(null));
            dispatch(setIsApprovalFlowLoading(true));
            try {
              const res = await triggerApprovalFlow(tour_id).unwrap();
              dispatch(setApprovalFlow(res?.data || res));
            } catch (e) {
            } finally {
              dispatch(setIsApprovalFlowLoading(false));
            }
          }}
          style={{
            width: moderateScale(38),
            height: moderateScale(38),
            borderRadius: moderateScale(19),
            backgroundColor: "rgba(255, 255, 255, 0.16)",
            borderWidth: 1,
            borderColor: "rgba(255, 255, 255, 0.28)",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Ionicons name="eye-outline" size={moderateScale(20)} color={CustomColors.white} />
        </TouchableOpacity>
      </View>
    ),
    [tour_id, dispatch, triggerApprovalFlow, CustomColors.white]
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      title: isViewMode ? "eClaim Tour Details" : "eClaim Tour",
      headerStyle: { backgroundColor: CustomColors.appThemeColor },
      headerShown: true,
      headerTintColor: CustomColors.textWhite,
      headerTitleStyle: {
        fontSize: moderateScale(18),
        fontFamily: Fonts.bold,
        color: CustomColors.textWhite,
        letterSpacing: 0.3,
      },
      headerShadowVisible: false,
      headerRight: HeaderRight,
    });
  }, [navigation, HeaderRight, CustomColors.appThemeColor, CustomColors.textWhite, isViewMode]);

  // Immediately populate form from route parameters if available
  useEffect(() => {
    if (
      tourDataParams &&
      (tourDataParams.requestno ||
        tourDataParams.employee_name ||
        tourDataParams.startdate ||
        tourDataParams.id)
    ) {
      dispatch(updateField(buildTourFormPayload(tourDataParams)));
      if (isViewMode) {
        setIsEditable(false);
      }
    }
  }, [tourDataParams, isViewMode, dispatch]);

  // If tour_id is a tour request number (e.g. "TR..."), resolve numeric ID
  useEffect(() => {
    if (tour_id && typeof tour_id === "string" && !/^\d+$/.test(tour_id)) {
      triggerMakerSummary({ tour_no: tour_id })
        .unwrap()
        .then((res) => {
          const list = Array.isArray(res?.data) ? res.data : [];
          if (list.length > 0 && list[0]?.id) {
            setTourId(list[0].id);
          }
        })
        .catch((e) => console.log("Failed to resolve numeric tour_id:", e));
    }
  }, [tour_id, triggerMakerSummary]);

  // Cleanup form state ONLY on screen unmount
  useEffect(() => {
    return () => {
      dispatch(resetForm());
      dispatch(clearDropdownData());
    };
  }, [dispatch]);

  // Fetch tour data, approval flow, and documents
  useEffect(() => {
    if (!isValidId(tour_id)) return;

    triggerTourDataGet({ tour_id });

    triggerApprovalFlow(tour_id)
      .unwrap()
      .then((res) => dispatch(setApprovalFlow(res?.data || res)))
      .catch(() => {});

    const fetchDocumentsDirect = async () => {
      try {
        const response = await fetch(
          `${Environment.taServiceUrl}/taserv/fetch_documents/${tour_id}`,
          {
            method: "GET",
            headers: {
              Authorization: `Token ${authToken}`,
              ...(csrfToken && { "X-CSRFToken": csrfToken }),
              ...(csrfCookie && { "X-CSRFCookie": csrfCookie }),
            },
          }
        );
        const res = await response.json();
        if (res) {
          dispatch(
            updateField({
              DocumentData: {
                tour_maker: res?.tour_maker || [],
                tour_approver: res?.tour_approver || [],
                tour_file_count: res?.tour_file_count || 0,
              },
            })
          );
        }
      } catch (e) {
        console.log("Failed to fetch documents directly:", e);
      }
    };

    fetchDocumentsDirect();
  }, [tour_id, triggerTourDataGet, triggerApprovalFlow, authToken]);

  useEffect(() => {
    if (tourData) {
      const tourStatus = tourData.tour_status;
      const appLevel = tourData.latest_applevel || 0;

      if (from === "CHECKER" || (tourStatus === "PENDING" && appLevel > 0)) {
        setIsChecker(true);
      }

      if (isViewMode) {
        setIsEditable(false);
      } else {
        const canEdit =
          from === "MAKER" &&
          tourStatus !== "APPROVED" &&
          tourStatus !== "REJECTED" &&
          tourStatus === "PENDING" &&
          tourStatus !== "RETURNED" &&
          tourStatus !== "CANCELLED";
        setIsEditable(canEdit);
      }

      const payload = buildTourFormPayload(tourData);
      dispatch(updateField(payload));
    }
  }, [tourData, isMaker, from, isViewMode, dispatch]);

  const cancelPickerRequest = (requestKey) => {
    pickerRequestIdsRef.current[requestKey] += 1;
    pickerLoadMoreLocksRef.current[requestKey] = false;
    const activeRequest = pickerRequestHandlesRef.current[requestKey];
    if (activeRequest) {
      activeRequest.abort();
      activeRequest.unsubscribe?.();
      pickerRequestHandlesRef.current[requestKey] = null;
    }
  };

  const cancelPickerSearch = (requestKey, timeoutRef, setSearchPending) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    cancelPickerRequest(requestKey);
    setSearchPending(false);
  };

  const schedulePickerSearch = ({
    text,
    requestKey,
    timeoutRef,
    setSearch,
    setPage,
    setList,
    setHasMore,
    setSearchPending,
    fetchPage,
    setLoading,
    setLoadingMore,
  }) => {
    const query = safeSearchText(text).trim();
    cancelPickerSearch(requestKey, timeoutRef, setSearchPending);
    setSearch(query);
    if (setPage) setPage(1);
    setList([]);
    setHasMore(false);
    setSearchPending(true);
    if (setLoadingMore) setLoadingMore(false);
    if (setLoading) setLoading(true);

    const runSearch = () => {
      timeoutRef.current = null;
      setHasMore(true);
      fetchPage(query, 1);
    };

    if (!query) {
      runSearch();
      return;
    }

    timeoutRef.current = setTimeout(runSearch, 250);
  };

  useEffect(() => () => {
    [
      reasonSearchTimeoutRef,
      permittedBySearchTimeoutRef,
      branchSearchTimeoutRef,
      approverSearchTimeoutRef,
    ].forEach((timeoutRef) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    });
    Object.keys(pickerRequestHandlesRef.current).forEach((requestKey) => {
      const requestHandle = pickerRequestHandlesRef.current[requestKey];
      if (!requestHandle) return;
      pickerRequestIdsRef.current[requestKey] += 1;
      pickerRequestHandlesRef.current[requestKey] = null;
      requestHandle.abort();
      requestHandle.unsubscribe?.();
    });
  }, []);

  const fetchPickerPage = async ({
    request,
    requestKey,
    page,
    append,
    setList,
    setPage,
    setHasMore,
    getKey,
    setLoading,
    setLoadingMore,
    setSearchPending,
    onError,
  }) => {
    if (append) {
      if (pickerLoadMoreLocksRef.current[requestKey]) {
        return pickerRequestIdsRef.current[requestKey];
      }
      pickerLoadMoreLocksRef.current[requestKey] = true;
    } else {
      cancelPickerRequest(requestKey);
    }

    const requestId = pickerRequestIdsRef.current[requestKey];
    let requestHandle;
    if (append) {
      setLoadingMore?.(true);
    } else {
      setLoading?.(true);
    }
    setPage(page);

    try {
      requestHandle = request();
      pickerRequestHandlesRef.current[requestKey] = requestHandle;
      const response = await requestHandle.unwrap();
      if (pickerRequestIdsRef.current[requestKey] !== requestId) return requestId;
      const rawData = Array.isArray(response?.data) ? response.data : [];
      const data = rawData;
      setList((previous) => {
        if (!append) return data;
        const existingKeys = new Set(previous.map((item) => String(getKey(item))));
        return [
          ...previous,
          ...data.filter((item) => !existingKeys.has(String(getKey(item)))),
        ];
      });
      setPage(page);
      setHasMore(
        response?.pagination?.has_next ??
          response?.has_next ??
          data.length >= 10
      );
    } catch (error) {
      if (pickerRequestIdsRef.current[requestKey] === requestId) {
        onError(error);
        if (!append) setList([]);
        setHasMore(false);
      }
    } finally {
      if (
        pickerRequestIdsRef.current[requestKey] === requestId &&
        (!requestHandle || pickerRequestHandlesRef.current[requestKey] === requestHandle)
      ) {
        if (requestHandle) {
          pickerRequestHandlesRef.current[requestKey] = null;
          requestHandle.unsubscribe?.();
        }
        if (append) {
          setLoadingMore?.(false);
          pickerLoadMoreLocksRef.current[requestKey] = false;
        } else {
          setLoading?.(false);
        }
        if (setSearchPending) setSearchPending(false);
      }
    }
    return requestId;
  };

  const fetchPermittedByPage = async (query, page, append = false) => {
    await fetchPickerPage({
      request: () => dispatch(
        apiSlice.endpoints.searchEmployee.initiate({ query, page })
      ),
      requestKey: "permittedBy",
      page,
      append,
      setList: setPermittedByList,
      setPage: setPermittedByPage,
      setHasMore: setHasMorePermittedBy,
      getKey: (item) => item.id ?? item.employeegid ?? item.code,
      setLoading: setIsPermittedByLoading,
      setLoadingMore: setIsPermittedByLoadingMore,
      setSearchPending: setIsPermittedBySearchPending,
      onError: (error) => {
        ToastMessage(getPickerErrorMessage(error, "Failed to fetch employees."));
      },
    });
  };

  const handleOpenPermittedByPicker = () => {
    if (!isEditable) return;
    cancelPickerSearch("permittedBy", permittedBySearchTimeoutRef, setIsPermittedBySearchPending);
    setIsPermittedByLoadingMore(false);
    setIsPermittedByPickerVisible(true);
    setPermittedBySearch("");
    setPermittedByPage(1);
    setHasMorePermittedBy(true);
    setPermittedByList([]);
    fetchPermittedByPage("", 1);
  };

  const handleSearchPermittedBy = (text) => {
    schedulePickerSearch({
      text,
      requestKey: "permittedBy",
      timeoutRef: permittedBySearchTimeoutRef,
      setSearch: setPermittedBySearch,
      setPage: setPermittedByPage,
      setList: setPermittedByList,
      setHasMore: setHasMorePermittedBy,
      setSearchPending: setIsPermittedBySearchPending,
      fetchPage: fetchPermittedByPage,
      setLoading: setIsPermittedByLoading,
      setLoadingMore: setIsPermittedByLoadingMore,
    });
  };

  const handleLoadMorePermittedBy = () => {
    if (
      !hasMorePermittedBy ||
      isPermittedByLoading ||
      isPermittedByLoadingMore ||
      pickerLoadMoreLocksRef.current.permittedBy ||
      permittedByList.length === 0
    ) return;
    fetchPermittedByPage(permittedBySearch, permittedByPage + 1, true);
  };

  const fetchBranchPage = async (query, page, append = false) => {
    await fetchPickerPage({
      request: () => triggerBranchList({ name: query, page }),
      requestKey: "branch",
      page,
      append,
      setList: setBranchList,
      setPage: setBranchPage,
      setHasMore: setHasMoreBranches,
      getKey: (item) => item.id ?? item.code,
      setLoading: setIsBranchLoading,
      setLoadingMore: setIsBranchLoadingMore,
      setSearchPending: setIsBranchSearchPending,
      onError: (error) => {
        ToastMessage(getPickerErrorMessage(error, "Failed to fetch branches."));
      },
    });
  };

  const handleOpenBranchPicker = () => {
    if (!isEditable && !isChecker) return;
    cancelPickerSearch("branch", branchSearchTimeoutRef, setIsBranchSearchPending);
    setIsBranchLoadingMore(false);
    setIsBranchPickerVisible(true);
    setBranchSearch("");
    setBranchPage(1);
    setHasMoreBranches(true);
    setBranchList([]);
    fetchBranchPage("", 1);
  };

  const handleSearchBranch = (text) => {
    schedulePickerSearch({
      text,
      requestKey: "branch",
      timeoutRef: branchSearchTimeoutRef,
      setSearch: setBranchSearch,
      setPage: setBranchPage,
      setList: setBranchList,
      setHasMore: setHasMoreBranches,
      setSearchPending: setIsBranchSearchPending,
      fetchPage: fetchBranchPage,
      setLoading: setIsBranchLoading,
      setLoadingMore: setIsBranchLoadingMore,
    });
  };

  const handleLoadMoreBranches = () => {
    if (
      !hasMoreBranches ||
      isBranchLoading ||
      isBranchLoadingMore ||
      pickerLoadMoreLocksRef.current.branch ||
      branchList.length === 0
    ) return;
    fetchBranchPage(branchSearch, branchPage + 1, true);
  };

  const fetchReasonPage = async (query, page, append = false) => {
    await fetchPickerPage({
      request: () => triggerReason({ name: query, page }),
      requestKey: "reason",
      page,
      append,
      setList: setReasonList,
      setPage: setReasonPage,
      setHasMore: setHasMoreReasons,
      getKey: (item) => item.id ?? item.code ?? item.name,
      setLoading: setIsReasonLoading,
      setLoadingMore: setIsReasonLoadingMore,
      setSearchPending: setIsReasonSearchPending,
      onError: (error) => {
        ToastMessage(getPickerErrorMessage(error, "Failed to fetch tour reasons."));
      },
    });
  };

  const openReasonPicker = () => {
    if (!isEditable) return;
    cancelPickerSearch("reason", reasonSearchTimeoutRef, setIsReasonSearchPending);
    setIsReasonLoadingMore(false);
    setIsReasonPickerVisible(true);
    setReasonSearch("");
    setReasonPage(1);
    setHasMoreReasons(true);
    setReasonList([]);
    fetchReasonPage("", 1);
  };

  const handleSearchReason = (text) => {
    schedulePickerSearch({
      text,
      requestKey: "reason",
      timeoutRef: reasonSearchTimeoutRef,
      setSearch: setReasonSearch,
      setPage: setReasonPage,
      setList: setReasonList,
      setHasMore: setHasMoreReasons,
      setSearchPending: setIsReasonSearchPending,
      fetchPage: fetchReasonPage,
      setLoading: setIsReasonLoading,
      setLoadingMore: setIsReasonLoadingMore,
    });
  };

  const handleLoadMoreReasons = () => {
    if (
      !hasMoreReasons ||
      isReasonLoading ||
      isReasonLoadingMore ||
      pickerLoadMoreLocksRef.current.reason ||
      reasonList.length === 0
    ) return;
    fetchReasonPage(reasonSearch, reasonPage + 1, true);
  };

  const fetchApproverPage = async (branchId, query, page, append = false) => {
    await fetchPickerPage({
      request: () => triggerEmployeeList({
        branch: branchId,
        name: query,
        page,
      }),
      requestKey: "approver",
      page,
      append,
      setList: setApproverList,
      setPage: setApproverPage,
      setHasMore: setHasMoreApprovers,
      getKey: (item) => item.id ?? item.employeegid ?? item.code,
      setLoading: setIsApproverLoading,
      setLoadingMore: setIsApproverLoadingMore,
      setSearchPending: setIsApproverSearchPending,
      onError: (error) => {
        ToastMessage(getPickerErrorMessage(error, "Failed to fetch approvers."));
      },
    });
  };

  const handleOpenApproverPicker = (branchId) => {
    if (!isEditable && !isChecker) return;
    if (!isValidId(branchId)) {
      ToastMessage("Please select a branch first.");
      return;
    }
    cancelPickerSearch("approver", approverSearchTimeoutRef, setIsApproverSearchPending);
    setIsApproverLoadingMore(false);
    setIsApproverPickerVisible(true);
    setApproverBranchId(branchId);
    setApproverSearch("");
    setApproverPage(1);
    setHasMoreApprovers(true);
    setApproverList([]);
    fetchApproverPage(branchId, "", 1);
  };

  const handleSearchApprovers = (text) => {
    schedulePickerSearch({
      text,
      requestKey: "approver",
      timeoutRef: approverSearchTimeoutRef,
      setSearch: setApproverSearch,
      setPage: setApproverPage,
      setList: setApproverList,
      setHasMore: setHasMoreApprovers,
      setSearchPending: setIsApproverSearchPending,
      setLoading: setIsApproverLoading,
      setLoadingMore: setIsApproverLoadingMore,
      fetchPage: (search, page) => {
        if (approverBranchId) {
          fetchApproverPage(approverBranchId, search, page);
        } else {
          setIsApproverLoading(false);
          setIsApproverLoadingMore(false);
          setIsApproverSearchPending(false);
          setHasMoreApprovers(false);
        }
      },
    });
  };

  const handleLoadMoreApprovers = () => {
    if (
      !approverBranchId ||
      !hasMoreApprovers ||
      isApproverLoading ||
      isApproverLoadingMore ||
      pickerLoadMoreLocksRef.current.approver ||
      approverList.length === 0
    ) return;
    fetchApproverPage(approverBranchId, approverSearch, approverPage + 1, true);
  };

  const handlePickLocalFiles = async () => {
    try {
      const selectedFiles = await pickDocuments(true);
      if (selectedFiles.length === 0) return;
      setFiles((prev) => [...prev, ...selectedFiles]);
    } catch (err) {
      ToastMessage("Failed to pick files.");
    }
  };

  const openCamera = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission required", "Camera access is needed.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];
        const newFile = {
          uri: asset.uri,
          name: asset.fileName || `camera_${Date.now()}.jpg`,
          type: asset.mimeType || "image/jpeg",
        };
        setFiles((prev) => [...prev, newFile]);
      }
    } catch (e) {
      ToastMessage("Failed to launch camera.");
    }
  };

  const handleRemoveLocalFile = (uri) => {
    setFiles((prev) => prev.filter((f) => f.uri !== uri));
  };

  const handleConfirmDate = (event, selectedDate, setFieldValue, values) => {
    setIsDatePickerVisible(false);
    if (event?.type === "dismissed" || !selectedDate) {
      setActiveDetailIndex(null);
      setDateTargetField(null);
      return;
    }

    const isoDate = selectedDate.toISOString();

    if (dateTargetField === "startDate") {
      setFieldValue("startDate", isoDate);
      if (values?.endDate) {
        setFieldValue("durationDays", diffInDays(isoDate, values.endDate));
      }
    } else if (dateTargetField === "endDate") {
      setFieldValue("endDate", isoDate);
      if (values?.startDate) {
        setFieldValue("durationDays", diffInDays(values.startDate, isoDate));
      }
    } else if (dateTargetField === "detailStart" && activeDetailIndex !== null) {
      setFieldValue(`details[${activeDetailIndex}].detailStartDate`, isoDate);
    } else if (dateTargetField === "detailEnd" && activeDetailIndex !== null) {
      setFieldValue(`details[${activeDetailIndex}].detailEndDate`, isoDate);
    }
    setActiveDetailIndex(null);
    setDateTargetField(null);
  };

// Approver Action Handlers

const handleApprove = async (values) => {
  console.log("Approver VALUES:", values);

  if (!values.approverRemarks?.trim()) {
    ToastMessage("Please enter Remarks");
    return;
  }

  try {
    setIsSubmitting(true);

    // Get the current approval record
    const currentApproval =
      tourData?.approve?.find(
        (item) =>
          Number(item.applevel) === Number(tourData?.latest_applevel)
      ) ||
      tourData?.approve?.[tourData?.approve?.length - 1];

    // Approval record ID
    const approvalId = currentApproval?.id;

    // Current approver employee ID
    const approvedById =
      tourData?.approver_data?.id ||
      currentApproval?.approvedby_id ||
      values.approval?.id;

    // Tour ID
    const tourId = tourData?.id || tour_id;

    if (!isValidId(tourId)) {
      ToastMessage("Tour ID not available.");
      return;
    }

    if (!isValidId(approvalId)) {
      ToastMessage("Approval ID not available.");
      console.log("Approval record not found:", tourData?.approve);
      return;
    }

    if (!isValidId(approvedById)) {
      ToastMessage("Approver employee ID not available.");
      console.log("Approver ID not found:", {
        approver_data: tourData?.approver_data,
        currentApproval,
        valuesApproval: values.approval,
      });
      return;
    }

    const payload = {
      id: Number(approvalId),
      tourgid: Number(tourId),
      apptype: "tour",
      applevel: Number(
        tourData?.latest_applevel ||
        currentApproval?.applevel ||
        1
      ),
      appcomment: values.approverRemarks.trim(),
      approvedby: Number(approvedById),
      status: "3",
    };

    console.log("================================");
    console.log("APPROVE PAYLOAD:", payload);
    console.log("Approval ID:", approvalId);
    console.log("Tour ID:", tourId);
    console.log("Approved By:", approvedById);
    console.log("================================");

    const response = await uploadMultipart({
      url: `${Environment.taServiceUrl}/taserv/tourapprove`,

      data: payload,

      files: (files || []).map((file, index) => ({
        uri: file.uri,
        name: file.name || `file_${index}.jpg`,
        type: file.type || file.mimeType || "image/jpeg",
        size: file.size || 0,
      })),

      headers: {
        Authorization: `Token ${authToken}`,
        ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
        ...(csrfCookie ? { "X-CSRFCookie": csrfCookie } : {}),
      },
    });

    console.log("Approval Response:", response);

    if (
      response?.status === "success" ||
      response?.message === "Success"
    ) {
      ToastMessage("Tour Approved Successfully");
      navigation.goBack();
    } else {
      ToastMessage(
        response?.description ||
        response?.message ||
        "Approval failed."
      );
    }
  } catch (error) {
    console.log("Approve Error:", error);
    ToastMessage("Approval failed.");
  } finally {
    setIsSubmitting(false);
  }
};



const handleReject = async (values) => {
  if (!values.approverRemarks) {
    ToastMessage("Please enter Remarks");
    return;
  }
  try {
    setIsSubmitting(true);

    const payload = {
      id: Id,
      tour_id: tourData?.tourid || tour_id,
      apptype: "tour",
      appcomment: values.approverRemarks,
    };

    const response = await uploadMultipart({
      url: `${Environment.taServiceUrl}/taserv/tourreject`,
      data: payload,
      files: (files || []).map((file, index) => ({
        uri: file.uri,
        name: file.name || `file_${index}.jpg`,
        type: file.type || file.mimeType || "image/jpeg",
        size: file.size || 0,
      })),
      headers: {
        Authorization: `Token ${authToken}`,
        ...(csrfToken && { "X-CSRFToken": csrfToken }),
        ...(csrfCookie && { "X-CSRFCookie": csrfCookie }),
      },
    });

    if (response?.status === "success" || response?.message === "Success") {
      ToastMessage("Tour Rejected Successfully");
      navigation.goBack();
    } else {
      ToastMessage(response?.description || response?.message || "Reject failed.");
    }
  } catch (e) {
    ToastMessage("Reject failed.");
  } finally {
    setIsSubmitting(false);
  }
};

const handleReturn = async (values) => {
  if (!values.approverRemarks) {
    ToastMessage("Please enter Remarks");
    return;
  }
  try {
    setIsSubmitting(true);

    const payload = {
      id: Id,
      tour_id: tourData?.tourid || tour_id,
      apptype: "tour",
      appcomment: values.approverRemarks,
    };

    const response = await uploadMultipart({
      url: `${Environment.taServiceUrl}/taserv/tourreturn`,
      data: payload,
      files: (files || []).map((file, index) => ({
        uri: file.uri,
        name: file.name || `file_${index}.jpg`,
        type: file.type || file.mimeType || "image/jpeg",
        size: file.size || 0,
      })),
      headers: {
        Authorization: `Token ${authToken}`,
        ...(csrfToken && { "X-CSRFToken": csrfToken }),
        ...(csrfCookie && { "X-CSRFCookie": csrfCookie }),
      },
    });

    if (response?.status === "success" || response?.message === "Success") {
      ToastMessage("Tour Returned Successfully");
      navigation.goBack();
    } else {
      ToastMessage(response?.description || response?.message || "Return failed.");
    }
  } catch (e) {
    ToastMessage("Return failed.");
  } finally {
    setIsSubmitting(false);
  }
};

  const handleForward = async (values) => {
    if (!values.approverRemarks) {
      ToastMessage("Please enter Remarks");
      return;
    }
    if (!values.approval?.id) {
      ToastMessage("Please Select Forward Approver Employee");
      return;
    }
    try {
      setIsSubmitting(true);
      const res = await triggerTourForward({
        data: {
          id: Id,
          tour_id: tourData?.tourid || tour_id,
          apptype: "tour",
          applevel: "2",
          appcomment: values.approverRemarks,
          approvedby: values.approval.id,
        },
      }).unwrap();

      if (res?.status === "success" || res?.message === "Success") {
        ToastMessage("Tour Forwarded Successfully");
        navigation.goBack();
      } else {
        ToastMessage(res?.description || "Forward failed.");
      }
    } catch (e) {
      ToastMessage("Forward failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelSubmit = async (values) => {
    if (!values.approverRemarks) {
      ToastMessage("Please enter Cancel Reason");
      return;
    }
    try {
      setIsSubmitting(true);
      const res = await triggerTourCancel({
        data: {
          tour_id: tour_id,
          apptype: "TourCancel",
          appcomment: values.approverRemarks,
          approval: values.approval?.id || 0,
          status: 1,
        },
      }).unwrap();

      if (res?.status === "success" || res?.message === "Success") {
        ToastMessage("Cancel Request Submitted Successfully");
        navigation.goBack();
      } else {
        ToastMessage(res?.description || "Cancel submission failed.");
      }
    } catch (e) {
      ToastMessage("Cancel submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (values) => {
    try {
      setIsSubmitting(true);
      const reasonId = Number(values.reason?.id || 0);

      const data = {
        id: values.id,
        requestno: values.tourNo ? String(values.tourNo).toUpperCase() : "NEW",
        requestdate: formatDateTime(values.requestDate || new Date()),
        reason: reasonId,
        startdate: formatDateAtNoon(values.startDate),
        enddate: formatDateAtNoon(values.endDate),
        durationdays: Number(values.durationDays || 1),
        ordernoremarks: values.remarks,
        permittedby: Number(values.permittedby?.id || 0),
        approval: Number(values.approval?.id || 0),
        empbranchgid: Number(values.empbranchgid?.id || 0),
        comments: values.comments || "",
        transfer_on_promotion: [6, 7, 8].includes(reasonId) ? Number(values.transfer_on_promotion || 0) : 0,
        quantum_of_funds: reasonId === 2 ? Number(values.quantum_of_funds) : null,
        opening_balance: reasonId === 2 ? Number(values.opening_balance) : null,
        debit_branch: reasonId === 12 ? values.debit_branch?.id || null : null,
        tour_exist: values.isOnGoingTour || values.isHoliday ? 1 : 0,

        detail: (values.details || []).map((item) => ({
          ...(item.id ? { id: item.id } : {}),
          startdate: formatDateAtNoon(item.detailStartDate),
          enddate: formatDateAtNoon(item.detailEndDate),
          startingpoint: String(item.startingpoint?.name || item.startingpoint).trim(),
          placeofvisit: String(item.placeofvisit?.name || item.placeofvisit).trim(),
          purposeofvisit: String(item.purposeofvisit).trim(),
        })),
      };
console.log("Submit Data:", data);
      const uploadFiles = (files || []).map((file, index) => ({
        uri: file.uri,
        name: file.name || `file_${index}.jpg`,
        type: file.type || file.mimeType || "image/jpeg",
        size: file.size || 0,
      }));
console.log("Upload Files:", uploadFiles);
      const response = await uploadMultipart({
        url: `${Environment.taServiceUrl}/taserv/tour`,
        data,
        files: uploadFiles,
        headers: {
          Authorization: `Token ${authToken}`,
          ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
          ...(csrfCookie ? { "X-CSRFCookie": csrfCookie } : {}),
        },
      });
console.log("Submit Response:", response);
      if (response?.status === "success" || response?.message === "Success") {
        ToastMessage("Tour Updated Successfully");
        navigation.goBack();
      } else {
        ToastMessage(response?.description || "Update failed.");
      }
    } catch (error) {
      ToastMessage("Upload failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWebViewFile = async (file) => {
    try {
      const fileExtension = file.file_name.split(".").pop().toLowerCase();
      const downloadUrl = `${Environment.taServiceUrl}/taserv/document_view?doc_option=view&id=${file.id}`;
      const localUri = FileSystem.cacheDirectory + `tempfile.${fileExtension}`;

      const response = await FileSystem.downloadAsync(downloadUrl, localUri, {
        headers: {
          Authorization: `Token ${authToken}`,
          ...(csrfToken && { "X-CSRFToken": csrfToken }),
          ...(csrfCookie && { "X-CSRFCookie": csrfCookie }),
        },
      });
      const fileInfo = await FileSystem.getInfoAsync(response.uri);
      if (!fileInfo.exists || fileInfo.isDirectory) {
        ToastMessage("Error: File not found or is invalid.");
        return;
      }

      const mimeType = "application/octet-stream";
      if (Platform.OS === "android") {
        const contentUri = await FileSystem.getContentUriAsync(response.uri);
        await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
          data: contentUri,
          flags: 1,
          type: mimeType,
        });
      } else {
        await WebBrowser.openBrowserAsync(response.uri);
      }
    } catch (error) {
      Alert.alert("Error", "Failed to load document.");
    }
  };

  const RenderDropdownItem = ({ options, onPress, setPickerStatus, selected }) => {
    const isSelected = selected?.value != null &&
      options?.value != null &&
      String(selected.value) === String(options.value);
    return (
      <TouchableOpacity
        onPress={() => {
          onPress(options);
          setPickerStatus(false);
        }}
        style={[styles.actionSheetOption, isSelected && styles.actionSheetOptionSelected]}
      >
        <Text allowFontScaling={false} style={[styles.actionSheetOptionText, isSelected && styles.actionSheetOptionTextSelected]}>
          {typeof options.label === "string" ? options.label : String(options.label ?? "")}
        </Text>
      </TouchableOpacity>
    );
  };

  const totalAttachmentCount =
    (travelForm.DocumentData?.tour_maker?.length || 0) + files.length;
  const renderSectionHeader = (icon, title, trailing = null) => (
    <View style={screenStyles.sectionHeaderWrap}>
      <View style={screenStyles.sectionHeaderLeft}>
        <View style={screenStyles.sectionIconBadge}>
          <Ionicons name={icon} size={moderateScale(18)} color={CustomColors.appThemeColor} />
        </View>
        <Text allowFontScaling={false} style={screenStyles.sectionHeaderTitle}>{title}</Text>
      </View>
      {trailing}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: CustomColors.appScreenColor }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: CustomColors.appScreenColor }}>
        <Formik enableReinitialize initialValues={travelForm} onSubmit={handleSubmit}>
          {({ values, handleChange, handleSubmit: formikSubmit, setFieldValue }) => (
            <>
              <ScrollView style={screenStyles.container} keyboardShouldPersistTaps="handled" ref={scrollViewRef}>

                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader("information-circle-outline", "Tour Information")}
                  <View style={screenStyles.infoGridRow}>
                    <View style={screenStyles.infoTile}>
                      <Text allowFontScaling={false} style={screenStyles.infoTileLabel}>Tour No</Text>
                      <View style={screenStyles.infoTileValueWrap}>
                        <Ionicons name="pricetag-outline" size={moderateScale(15)} color={CustomColors.appThemeColor} />
                        <Text allowFontScaling={false} style={screenStyles.infoTileValueHighlight}>
                          {values.tourNo?.toString() || "-"}
                        </Text>
                      </View>
                    </View>
                    <View style={screenStyles.infoTile}>
                      <Text allowFontScaling={false} style={screenStyles.infoTileLabel}>Requested Date</Text>
                      <View style={screenStyles.infoTileValueWrap}>
                        <Ionicons name="calendar-outline" size={moderateScale(15)} color={CustomColors.textGray} />
                        <Text allowFontScaling={false} style={screenStyles.infoTileValue}>
                          {formatDate(values.requestDate)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader("person-outline", "Employee Details")}
                  <View style={screenStyles.empProfileCard}>
                    <View style={screenStyles.empAvatarWrap}>
                      <Ionicons name="person" size={moderateScale(22)} color={CustomColors.appThemeColor} />
                    </View>
                    <View style={{ flex: 1, marginLeft: horizontalScale(10) }}>
                      <Text allowFontScaling={false} style={screenStyles.empNameText}>
                        {values.empName || "Employee Name"}
                      </Text>
                      <Text allowFontScaling={false} style={screenStyles.empCodeBadge}>
                        Emp Code: {values.empCode || "N/A"}
                      </Text>
                    </View>
                  </View>
                  <View style={screenStyles.infoGridRow}>
                    <View style={screenStyles.infoTile}>
                      <Text allowFontScaling={false} style={screenStyles.infoTileLabel}>Designation</Text>
                      <Text allowFontScaling={false} style={screenStyles.infoTileValue} numberOfLines={1}>
                        {values.empDesign || "-"}
                      </Text>
                    </View>
                    <View style={screenStyles.infoTile}>
                      <Text allowFontScaling={false} style={screenStyles.infoTileLabel}>Grade</Text>
                      <Text allowFontScaling={false} style={screenStyles.infoTileValue} numberOfLines={1}>
                        {values.empGrade || "-"}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader("briefcase-outline", "Tour Details")}
                  <View style={screenStyles.fieldGroup}>
                    <Text allowFontScaling={false} style={screenStyles.fieldLabel}>
                      Tour Reason <Text style={screenStyles.mandatory}>*</Text>
                    </Text>
                    <TouchableOpacity
                      onPress={openReasonPicker}
                      style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}
                      disabled={!isEditable}
                      activeOpacity={0.8}
                    >
                      <Text
                        allowFontScaling={false}
                        style={values.reason?.name || (typeof values.reason === "string" && values.reason)
                          ? screenStyles.fieldPickerText
                          : screenStyles.fieldPickerPlaceholder}
                        numberOfLines={1}
                      >
                        {values.reason?.name
                          ? String(values.reason.name)
                          : typeof values.reason === "string" && values.reason
                          ? values.reason
                          : "Select Reason"}
                      </Text>
                      {isEditable && <Ionicons name="chevron-down" size={18} color={CustomColors.mediumGray} />}
                    </TouchableOpacity>
                  </View>

                  <View style={screenStyles.infoGridRow}>
                    <TouchableOpacity
                      style={screenStyles.dateColumn}
                      disabled={!isEditable}
                      onPress={() => {
                        setDateTargetField("startDate");
                        setIsDatePickerVisible(true);
                      }}
                    >
                      <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Tour Start Date</Text>
                      <View style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}>
                        <Text allowFontScaling={false} style={values.startDate ? screenStyles.fieldPickerText : screenStyles.fieldPickerPlaceholder}>
                          {formatDate(values.startDate) || "Start Date"}
                        </Text>
                        <Ionicons name="calendar-outline" size={18} color={CustomColors.appThemeColor} />
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={screenStyles.dateColumn}
                      disabled={!isEditable}
                      onPress={() => {
                        setDateTargetField("endDate");
                        setIsDatePickerVisible(true);
                      }}
                    >
                      <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Tour End Date</Text>
                      <View style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}>
                        <Text allowFontScaling={false} style={values.endDate ? screenStyles.fieldPickerText : screenStyles.fieldPickerPlaceholder}>
                          {formatDate(values.endDate) || "End Date"}
                        </Text>
                        <Ionicons name="calendar-outline" size={18} color={CustomColors.appThemeColor} />
                      </View>
                    </TouchableOpacity>
                  </View>

                  <View style={screenStyles.durationBadgeWrap}>
                    <Ionicons name="time-outline" size={16} color={CustomColors.appThemeColor} />
                    <Text allowFontScaling={false} style={screenStyles.durationBadgeText}>
                      Total Tour Days: <Text style={{ fontFamily: Fonts.bold }}>{String(values.durationDays || 0)} Days</Text>
                    </Text>
                  </View>

                  <View style={screenStyles.fieldGroup}>
                    <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Order No or Remarks</Text>
                    <TextInput
                      style={[screenStyles.fieldInput, !isEditable && screenStyles.fieldInputDisabled]}
                      value={values.remarks}
                      onChangeText={handleChange("remarks")}
                      editable={isEditable}
                      allowFontScaling={false}
                    />
                  </View>

                  <View style={screenStyles.fieldGroup}>
                    <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Permitted By</Text>
                    <TouchableOpacity
                      onPress={handleOpenPermittedByPicker}
                      disabled={!isEditable}
                      style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}
                      activeOpacity={0.8}
                    >
                      <Text
                        allowFontScaling={false}
                        style={(values.permittedby?.full_name || values.permittedby?.name)
                          ? screenStyles.fieldPickerText
                          : screenStyles.fieldPickerPlaceholder}
                        numberOfLines={1}
                      >
                        {formatCodeAndName(
                          values.permittedby?.code,
                          values.permittedby?.full_name || values.permittedby?.name
                        ) || "Select Employee"}
                      </Text>
                      {isEditable && <Ionicons name="chevron-down" size={18} color={CustomColors.mediumGray} />}
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader(
                    "map-outline",
                    "Tour Itinerary",
                    <View style={screenStyles.legBadge}>
                      <Text allowFontScaling={false} style={screenStyles.legBadgeText}>
                        {values.details?.length || 0} {(values.details?.length || 0) === 1 ? "Stop" : "Stops"}
                      </Text>
                    </View>
                  )}
                  {(!values.details || values.details.length === 0) ? (
                    <Text
                      allowFontScaling={false}
                      style={{
                        color: CustomColors.textGray,
                        fontSize: moderateScale(13),
                        marginVertical: verticalScale(8),
                      }}
                    >
                      No itinerary details available
                    </Text>
                  ) : (
                    (values.details || []).map((item, index) => (
                      <View key={index} style={screenStyles.itineraryLegCard}>
                        <View style={screenStyles.itineraryLegHeader}>
                          <View style={screenStyles.legBadge}>
                            <Text allowFontScaling={false} style={screenStyles.legBadgeText}>Leg {index + 1}</Text>
                          </View>
                        </View>

                        <View style={screenStyles.infoGridRow}>
                          <TouchableOpacity
                            style={screenStyles.dateColumn}
                            disabled={!isEditable}
                            onPress={() => {
                              if (!values?.startDate || !values?.endDate) {
                                ToastMessage("Please select Tour Start Date and Tour End Date first");
                                return;
                              }
                              setDateTargetField("detailStart");
                              setActiveDetailIndex(index);
                              setIsDatePickerVisible(true);
                            }}
                          >
                            <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Start Date</Text>
                            <View style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}>
                              <Text allowFontScaling={false} style={item.detailStartDate ? screenStyles.fieldPickerText : screenStyles.fieldPickerPlaceholder}>
                                {formatDate(item.detailStartDate) || "Start Date"}
                              </Text>
                              <Ionicons name="calendar-outline" size={17} color={CustomColors.appThemeColor} />
                            </View>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={screenStyles.dateColumn}
                            disabled={!isEditable}
                            onPress={() => {
                              if (!values?.startDate || !values?.endDate) {
                                ToastMessage("Please select Tour Start Date and Tour End Date first");
                                return;
                              }
                              setDateTargetField("detailEnd");
                              setActiveDetailIndex(index);
                              setIsDatePickerVisible(true);
                            }}
                          >
                            <Text allowFontScaling={false} style={screenStyles.fieldLabel}>End Date</Text>
                            <View style={[screenStyles.fieldPicker, !isEditable && screenStyles.fieldInputDisabled]}>
                              <Text allowFontScaling={false} style={item.detailEndDate ? screenStyles.fieldPickerText : screenStyles.fieldPickerPlaceholder}>
                                {formatDate(item.detailEndDate) || "End Date"}
                              </Text>
                              <Ionicons name="calendar-outline" size={17} color={CustomColors.appThemeColor} />
                            </View>
                          </TouchableOpacity>
                        </View>

                        <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Starting Point</Text>
                        <TextInput
                          style={[screenStyles.fieldInput, !isEditable && screenStyles.fieldInputDisabled]}
                          value={item.startingpoint}
                          onChangeText={(text) => setFieldValue(`details[${index}].startingpoint`, text)}
                          editable={isEditable}
                          allowFontScaling={false}
                        />

                        <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Place of Visit</Text>
                        <TextInput
                          style={[screenStyles.fieldInput, !isEditable && screenStyles.fieldInputDisabled]}
                          value={item.placeofvisit}
                          onChangeText={(text) => setFieldValue(`details[${index}].placeofvisit`, text)}
                          editable={isEditable}
                          allowFontScaling={false}
                        />

                        <Text allowFontScaling={false} style={screenStyles.fieldLabel}>Purpose of Visit</Text>
                        <TextInput
                          style={[screenStyles.fieldInput, !isEditable && screenStyles.fieldInputDisabled]}
                          value={item.purposeofvisit}
                          onChangeText={(text) => setFieldValue(`details[${index}].purposeofvisit`, text)}
                          editable={isEditable}
                          allowFontScaling={false}
                        />
                      </View>
                    ))
                  )}
                </View>

                {/* Upload Attachments Section */}
                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader("attach-outline", "Upload Attachments")}

                  {(isEditable || isChecker) && (
                    <View style={screenStyles.fileActionRow}>
                      <TouchableOpacity style={screenStyles.fileActionBtn} onPress={handlePickLocalFiles} activeOpacity={0.8}>
                        <Ionicons name="document-attach-outline" size={20} color="#ffffff" />
                        <Text allowFontScaling={false} style={screenStyles.fileActionText}>Pick Files</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[screenStyles.fileActionBtn, screenStyles.fileActionBtnCamera]}
                        onPress={openCamera}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="camera-outline" size={20} color="#ffffff" />
                        <Text allowFontScaling={false} style={screenStyles.fileActionText}>Camera</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Local Selected Files Display */}
                  {files.length > 0 && (
                    <FileDisplaySection
                      title="Selected Files"
                      files={files}
                      removeFile={handleRemoveLocalFile}
                      isEditable={isEditable || isChecker}
                    />
                  )}

                  <TouchableOpacity
                    style={screenStyles.attachmentActionBtn}
                    onPress={() => setIsAttachmentModalVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="attach-outline" size={18} color={CustomColors.appThemeColor} />
                    <Text allowFontScaling={false} style={screenStyles.attachmentActionText}>
                      View All Attachments ({totalAttachmentCount})
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* To Approver Section */}
                <View style={screenStyles.sectionCard}>
                  {renderSectionHeader("shield-checkmark-outline", "To Approver")}

                  <View style={screenStyles.fieldGroup}>
                    <Text allowFontScaling={false} style={screenStyles.fieldLabel}>
                      Approver Branch <Text style={screenStyles.mandatory}>*</Text>
                    </Text>
                    <TouchableOpacity
                      onPress={handleOpenBranchPicker}
                      disabled={!isEditable && !isChecker}
                      style={[screenStyles.fieldPicker, !isEditable && !isChecker && screenStyles.fieldInputDisabled]}
                      activeOpacity={0.8}
                    >
                      <Text allowFontScaling={false} style={values.empbranchgid?.name ? screenStyles.fieldPickerText : screenStyles.fieldPickerPlaceholder} numberOfLines={1}>
                        {formatCodeAndName(values.empbranchgid?.code, values.empbranchgid?.name) || "Select Branch"}
                      </Text>
                      {(isEditable || isChecker) && <Ionicons name="chevron-down" size={18} color={CustomColors.mediumGray} />}
                    </TouchableOpacity>
                  </View>

                  <View style={screenStyles.fieldGroup}>
                    <Text allowFontScaling={false} style={screenStyles.fieldLabel}>
                      Approver Employee <Text style={screenStyles.mandatory}>*</Text>
                    </Text>
                    <TouchableOpacity
                      onPress={() => handleOpenApproverPicker(values.empbranchgid?.id)}
                      disabled={(!isEditable && !isChecker) || !isValidId(values.empbranchgid?.id)}
                      style={[screenStyles.fieldPicker, !isEditable && !isChecker && screenStyles.fieldInputDisabled]}
                      activeOpacity={0.8}
                    >
                      <Text
                        allowFontScaling={false}
                        style={(values.approval?.full_name || values.approval?.name)
                          ? screenStyles.fieldPickerText
                          : screenStyles.fieldPickerPlaceholder}
                        numberOfLines={1}
                      >
                        {formatCodeAndName(
                          values.approval?.code,
                          values.approval?.full_name || values.approval?.name
                        ) || "Select Employee"}
                      </Text>
                      {(isEditable || isChecker) && <Ionicons name="chevron-down" size={18} color={CustomColors.mediumGray} />}
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Approver Remarks Section */}
                {(from === "CHECKER") || (from === "CANCEL_MAKER") ? (
                  <View style={screenStyles.sectionCard}>
                    {renderSectionHeader("chatbox-ellipses-outline", isChecker ? "Approver Remarks" : "Cancel Remarks")}
                    <TextInput
                      style={[screenStyles.fieldInput, { minHeight: verticalScale(80), textAlignVertical: "top" }]}
                      editable={true}
                      placeholder="Enter remarks here..."
                      placeholderTextColor={isDark ? "#64748b" : "#94a3b8"}
                      value={values.approverRemarks}
                      onChangeText={handleChange("approverRemarks")}
                      multiline
                      allowFontScaling={false}
                    />
                  </View>
                ): null}

                <View style={{ height: 80 }} />
              </ScrollView>

              {/* Action Buttons Container */}
              <View style={screenStyles.submitBar}>
                {from === "MAKER" && isMaker && (
                  <TouchableOpacity
                    style={[
                      screenStyles.submitBtn,
                      (isSubmitting || !isEditable) && screenStyles.submitBtnDisabled,
                    ]}
                    onPress={formikSubmit}
                    disabled={isSubmitting || !isEditable}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color={CustomColors.textWhite} />
                    ) : (
                      <Text allowFontScaling={false} style={screenStyles.submitBtnText}>Update Tour</Text>
                    )}
                  </TouchableOpacity>
                )}

                {/* 🔑 Approver Action Buttons Grid (Approve, Reject, Return, Forward) */}
                {console.log("FROM:", from, "IS CHECKER:", isChecker,"condition:", from === "CHECKER" && isChecker)}
                {from ==="CHECKER"&&isChecker && (
                  
                  <View style={modalstyles.checkerBtnContainer}>
                    <TouchableOpacity
                      style={[modalstyles.actionBtn, modalstyles.approveBtn]}
                      onPress={() => handleApprove(values)}
                      disabled={isSubmitting}
                    >
                      <Text style={modalstyles.btnLabel}>Approve</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[modalstyles.actionBtn, modalstyles.rejectBtn]}
                      onPress={() => handleReject(values)}
                      disabled={isSubmitting}
                    >
                      <Text style={modalstyles.btnLabel}>Reject</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[modalstyles.actionBtn, modalstyles.returnBtn]}
                      onPress={() => handleReturn(values)}
                      disabled={isSubmitting}
                    >
                      <Text style={modalstyles.btnLabel}>Return</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[modalstyles.actionBtn, modalstyles.forwardBtn]}
                      onPress={() => handleForward(values)}
                      disabled={isSubmitting}
                    >
                      <Text style={modalstyles.btnLabel}>Forward</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Cancel Maker Actions */}
                {isCancelMaker && (
                  <TouchableOpacity
                    style={screenStyles.submitBtn}
                    onPress={() => handleCancelSubmit(values)}
                    disabled={isSubmitting}
                  >
                    <Text allowFontScaling={false} style={screenStyles.submitBtnText}>Submit Cancel Request</Text>
                  </TouchableOpacity>
                )}

                {/* View Mode Back Button */}
                {isViewMode && (
                  <TouchableOpacity
                    style={screenStyles.submitBtn}
                    onPress={() => navigation.goBack()}
                  >
                    <Text allowFontScaling={false} style={screenStyles.submitBtnText}>Back</Text>
                  </TouchableOpacity>
                )}
              </View>

              {isDatePickerVisible && (() => {
                let pickerValue = new Date();
                let minDate = undefined;
                let maxDate = undefined;

                if (activeDetailIndex !== null && (dateTargetField === "detailStart" || dateTargetField === "detailEnd")) {
                  const leg = values?.details?.[activeDetailIndex];
                  const tourStart = values?.startDate ? new Date(values.startDate) : null;
                  const tourEnd = values?.endDate ? new Date(values.endDate) : null;

                  minDate = tourStart || undefined;
                  maxDate = tourEnd || undefined;

                  if (dateTargetField === "detailStart") {
                    if (leg?.detailStartDate) {
                      pickerValue = new Date(leg.detailStartDate);
                    } else if (tourStart) {
                      pickerValue = tourStart;
                    }
                  } else if (dateTargetField === "detailEnd") {
                    if (leg?.detailStartDate) {
                      minDate = new Date(leg.detailStartDate);
                    }
                    if (leg?.detailEndDate) {
                      pickerValue = new Date(leg.detailEndDate);
                    } else if (leg?.detailStartDate) {
                      pickerValue = new Date(leg.detailStartDate);
                    } else if (tourEnd) {
                      pickerValue = tourEnd;
                    }
                  }

                  if (minDate && pickerValue < minDate) {
                    pickerValue = minDate;
                  }
                  if (maxDate && pickerValue > maxDate) {
                    pickerValue = maxDate;
                  }
                } else {
                  if (dateTargetField === "startDate") {
                    if (values?.startDate) {
                      pickerValue = new Date(values.startDate);
                    }
                  } else if (dateTargetField === "endDate") {
                    if (values?.endDate) {
                      pickerValue = new Date(values.endDate);
                    } else if (values?.startDate) {
                      pickerValue = new Date(values.startDate);
                    }
                    if (values?.startDate) {
                      minDate = new Date(values.startDate);
                    }
                  }
                }

                return (
                  <DateTimePicker
                    value={pickerValue}
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    minimumDate={minDate}
                    maximumDate={maxDate}
                    onChange={(evt, date) => handleConfirmDate(evt, date, setFieldValue, values)}
                  />
                );
              })()}
              {isReasonPickerVisible && (
                <CustomActionSheetPicker
                  pickerStatus={isReasonPickerVisible}
                  setPickerStatus={(visible) => {
                    if (!visible) {
                      cancelPickerSearch("reason", reasonSearchTimeoutRef, setIsReasonSearchPending);
                      setIsReasonLoading(false);
                      setIsReasonLoadingMore(false);
                    }
                    setIsReasonPickerVisible(visible);
                  }}
                  title="Select Reason"
                  optionsData={reasonList.map((reason) => ({
                    label: String(reason.name ?? ""),
                    value: reason.id,
                    raw: reason,
                  }))}
                  RenderItem={RenderDropdownItem}
                  onPress={(selected) => {
                    setFieldValue("reason", { id: selected.raw.id, name: selected.raw.name });
                    setIsReasonPickerVisible(false);
                  }}
                  selected={{
                    label: values.reason?.name,
                    value: values.reason?.id,
                  }}
                  onSearch={handleSearchReason}
                  isLoading={isReasonLoading || isReasonSearchPending}
                  isFetchingMore={isReasonLoadingMore}
                  onEndReached={handleLoadMoreReasons}
                  hasMoreData={hasMoreReasons}
                />
              )}

              {isPermittedByPickerVisible && (
                <CustomActionSheetPicker
                  pickerStatus={isPermittedByPickerVisible}
                  setPickerStatus={(visible) => {
                    if (!visible) {
                      cancelPickerSearch("permittedBy", permittedBySearchTimeoutRef, setIsPermittedBySearchPending);
                      setIsPermittedByLoading(false);
                      setIsPermittedByLoadingMore(false);
                    }
                    setIsPermittedByPickerVisible(visible);
                  }}
                  title="Select Permitted By"
                  optionsData={permittedByList.map((emp) => ({
                    label: formatCodeAndName(emp.code, emp.full_name || emp.name || ""),
                    value: emp.id ?? emp.employeegid,
                    raw: emp,
                  }))}
                  RenderItem={RenderDropdownItem}
                  onPress={(selected) => {
                    setFieldValue("permittedby", normalizePerson(selected.raw));
                    setIsPermittedByPickerVisible(false);
                  }}
                  selected={{
                    label: values.permittedby?.full_name || values.permittedby?.name,
                    value: values.permittedby?.id,
                  }}
                  onSearch={handleSearchPermittedBy}
                  isLoading={isPermittedByLoading || isPermittedBySearchPending}
                  isFetchingMore={isPermittedByLoadingMore}
                  onEndReached={handleLoadMorePermittedBy}
                  hasMoreData={hasMorePermittedBy}
                />
              )}

              {isBranchPickerVisible && (
                <CustomActionSheetPicker
                  pickerStatus={isBranchPickerVisible}
                  setPickerStatus={(visible) => {
                    if (!visible) {
                      cancelPickerSearch("branch", branchSearchTimeoutRef, setIsBranchSearchPending);
                      setIsBranchLoading(false);
                      setIsBranchLoadingMore(false);
                    }
                    setIsBranchPickerVisible(visible);
                  }}
                  title="Select Approver Branch"
                  optionsData={branchList.map((branch) => ({
                    label: formatCodeAndName(branch.code, branch.name || ""),
                    value: branch.id,
                    raw: branch,
                  }))}
                  RenderItem={RenderDropdownItem}
                  onPress={(selected) => {
                    setFieldValue("empbranchgid", normalizeBranch(selected.raw));
                    setFieldValue("approval", null);
                    setIsBranchPickerVisible(false);
                  }}
                  selected={{
                    label: values.empbranchgid?.name,
                    value: values.empbranchgid?.id,
                  }}
                  onSearch={handleSearchBranch}
                  isLoading={isBranchLoading || isBranchSearchPending}
                  isFetchingMore={isBranchLoadingMore}
                  onEndReached={handleLoadMoreBranches}
                  hasMoreData={hasMoreBranches}
                />
              )}

              {isApproverPickerVisible && (
                <CustomActionSheetPicker
                  pickerStatus={isApproverPickerVisible}
                  setPickerStatus={(visible) => {
                    if (!visible) {
                      cancelPickerSearch("approver", approverSearchTimeoutRef, setIsApproverSearchPending);
                      setIsApproverLoading(false);
                      setIsApproverLoadingMore(false);
                    }
                    setIsApproverPickerVisible(visible);
                  }}
                  title="Select Approver Employee"
                  optionsData={approverList.map((emp) => ({
                    label: formatCodeAndName(
                      emp.code,
                      emp.full_name || emp.name || emp.employee_name || ""
                    ),
                    value: emp.id ?? emp.employeegid,
                    raw: emp,
                  }))}
                  RenderItem={RenderDropdownItem}
                  onPress={(selected) => {
                    setFieldValue("approval", normalizePerson(selected.raw));
                    setIsApproverPickerVisible(false);
                  }}
                  selected={{
                    label: values.approval?.full_name || values.approval?.name,
                    value: values.approval?.id,
                  }}
                  onSearch={handleSearchApprovers}
                  isLoading={isApproverLoading || isApproverSearchPending}
                  isFetchingMore={isApproverLoadingMore}
                  onEndReached={handleLoadMoreApprovers}
                  hasMoreData={hasMoreApprovers}
                />
              )}
            </>
          )}
        </Formik>
      </SafeAreaView>

      {/* Attachments Popup Modal */}
      <Modal animationType="slide" transparent={true} visible={isAttachmentModalVisible} onRequestClose={() => setIsAttachmentModalVisible(false)}>
        <View style={modalstyles.modalOverlay}>
          <View style={modalstyles.modalContent}>
            <TouchableOpacity onPress={() => setIsAttachmentModalVisible(false)} style={modalstyles.modalHeaderIcon}>
              <MaterialIcons name="close" size={24} color={CustomColors.textRed} />
            </TouchableOpacity>
            <Text allowFontScaling={false} style={modalstyles.modalTitle}>Attachments</Text>

            <ScrollView>
              {files.length > 0 && (
                <FileDisplaySection
                  title="Newly Attached Files"
                  files={files}
                  removeFile={handleRemoveLocalFile}
                  isEditable={isEditable || isChecker}
                />
              )}

              {(travelForm.DocumentData?.tour_maker || travelForm.DocumentData?.data)?.length > 0 ? (
                <FileDisplaySection
                  title="Tour Maker Attached Files"
                  files={travelForm.DocumentData?.tour_maker || travelForm.DocumentData?.data}
                  handleWebViewFile={handleWebViewFile}
                  isEditable={false}
                />
              ) : (
                <Text allowFontScaling={false} style={modalstyles.noDataText}>No Tour attachments found.</Text>
              )}

              {travelForm.DocumentData?.tour_approver?.length > 0 && (
                <FileDisplaySection
                  title="Tour Approver Attached Files"
                  files={travelForm.DocumentData.tour_approver}
                  handleWebViewFile={handleWebViewFile}
                  isEditable={false}
                />
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Approval View Modal */}
      <Modal animationType="slide" transparent={true} visible={isApprovalModalVisible} onRequestClose={() => setIsApprovalModalVisible(false)}>
        <View style={modalstyles.modalOverlay}>
          <View style={modalstyles.modalContent}>
            <TouchableOpacity onPress={() => setIsApprovalModalVisible(false)} style={modalstyles.modalHeaderIcon}>
              <MaterialIcons name="close" size={24} color={CustomColors.textRed} />
            </TouchableOpacity>
            <Text allowFontScaling={false} style={modalstyles.modalTitle}>Approval View</Text>

            {isApprovalFlowLoading ? (
              <ActivityIndicator style={{ padding: 10 }} />
            ) : approvalFlow?.approve && approvalFlow.approve.length > 0 ? (
              <ScrollView>
                {approvalFlow.approve.map((step, index) => (
                  <View key={step.id?.toString() || index.toString()} style={modalstyles.approvalStepCard}>
                    <View style={modalstyles.statusBadge}>
                      <Text allowFontScaling={false} style={modalstyles.statusBadgeText}>
                        {step.apptype} - Level {step.applevel}
                      </Text>
                    </View>
                    <Text allowFontScaling={false} style={modalstyles.cardLabel}>Date: {step.approveddate || "N/A"}</Text>
                    <Text allowFontScaling={false} style={modalstyles.cardLabel}>Approved By: {step.approvedby || "N/A"}</Text>
                    <Text allowFontScaling={false} style={modalstyles.cardLabel}>Comment: {step.appcomment || step.comment || "N/A"}</Text>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text allowFontScaling={false} style={modalstyles.noDataText}>No approval flow details available.</Text>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

export default TravelMakerEditScreen;
