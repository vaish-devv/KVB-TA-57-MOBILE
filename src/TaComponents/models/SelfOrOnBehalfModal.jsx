import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  BackHandler,
} from "react-native";
import {
  useLazyBranchListQuery,
  useLazyOnBehalfListQuery,
  useOnbeHalfDataGetQuery,
} from "../../redux/rtk_query/apiSlice";
import { getCustomColors } from "../../styles/CustomColors";
import { moderateScale, verticalScale, horizontalScale } from "../../styles/Metrics";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import CustomActionSheetPicker from '../../TaComponents/pickers/ActionSheetPicker';

const RADIO_OPTIONS = [
  { value: 1, display: "Self" },
  { value: 0, display: "Onbehalf" },
];

const normalizeOnBehalfEmployee = (employee) => ({
  ...employee,
  id: employee?.employeegid ?? employee?.id,
  full_name: employee?.employee_name || employee?.full_name,
  name: employee?.employee_name || employee?.name,
  code: employee?.employee_code || employee?.code,
});

const normalizeOnBehalfEmployees = (employees) =>
  Array.isArray(employees) ? employees.map(normalizeOnBehalfEmployee) : [];

const SelfOrOnBehalfModal = ({ visible, onSubmit, onClose, title = "Add Onbehalf Of" }) => {
  const isDark = useSelector((state) => state.theme.isDark);
  const CustomColors = getCustomColors(isDark);

  const {
    data: onBehalfPermission,
    isFetching: isPermissionLoading,
    isSuccess: isPermissionSuccess,
    isError: isPermissionError,
  } = useOnbeHalfDataGetQuery(undefined, { skip: !visible });
  const hasOnBehalfPermission = onBehalfPermission?.status === true;
  const isPermissionChecked =
    !isPermissionLoading && (isPermissionSuccess || isPermissionError);

  const [status, setStatus] = useState(null); // 1 = self, 0 = onbehalf

  const [selectedBranch, setSelectedBranch] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const [isBranchPickerVisible, setBranchPickerVisible] = useState(false);
  const [branchList, setBranchList] = useState([]);
  const [branchPage, setBranchPage] = useState(1);
  const [hasMoreBranch, setHasMoreBranch] = useState(true);
  const [currentBranchQuery, setCurrentBranchQuery] = useState("");

  const [isEmpPickerVisible, setEmpPickerVisible] = useState(false);
  const [empList, setEmpList] = useState([]);
  const [empPage, setEmpPage] = useState(1);
  const [hasMoreEmp, setHasMoreEmp] = useState(true);
  const [currentEmpQuery, setCurrentEmpQuery] = useState("");

  const [triggerBranch, { isFetching: isBranchLoading }] = useLazyBranchListQuery();
  const [triggerOnBehalfEmployees, { isFetching: isEmpLoading }] =
    useLazyOnBehalfListQuery();
  const debounceRef = useRef(null);

  const showRadioBtn = status === 0;
  const showDisabled =
    status === null || (status === 0 && (!selectedBranch || !selectedEmployee));

  // Block Android back button (mirrors backdrop static behavior)
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [visible]);

  const resetLocalState = () => {
    setStatus(null);
    setSelectedBranch(null);
    setSelectedEmployee(null);
    setBranchList([]);
    setBranchPage(1);
    setHasMoreBranch(true);
    setCurrentBranchQuery("");
    setEmpList([]);
    setEmpPage(1);
    setHasMoreEmp(true);
    setCurrentEmpQuery("");
  };

  useEffect(() => {
    if (visible) resetLocalState();
  }, [visible]);

  useEffect(() => {
    if (!visible || isPermissionLoading || !isPermissionChecked) return;

    if (!hasOnBehalfPermission) {
      if (typeof onClose === "function") {
        onClose();
      }
    }
  }, [
    visible,
    isPermissionLoading,
    isPermissionChecked,
    hasOnBehalfPermission,
    onClose,
  ]);

  const expensedatas = (option) => {
    setStatus(option.value);
    setSelectedBranch(null);
    setSelectedEmployee(null);
    setEmpList([]);
  };

  // Branch picker methods
  const openBranchPicker = () => {
    setBranchPickerVisible(true);
    setCurrentBranchQuery("");
    setBranchPage(1);
    setHasMoreBranch(true);
    setBranchList([]);
    triggerBranch({ name: "", page: 1 })
      .unwrap()
      .then((res) => setBranchList(res?.data || []))
      .catch(() => setBranchList([]));
  };

  const handleSearchBranch = useCallback(
    (text) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        setCurrentBranchQuery(text);
        setBranchPage(1);
        setHasMoreBranch(true);
        setBranchList([]);
        try {
          const res = await triggerBranch({ name: text, page: 1 }).unwrap();
          setBranchList(res?.data || []);
          setHasMoreBranch(res?.pagination?.has_next ?? false);
        } catch {
          setBranchList([]);
        }
      }, 300);
    },
    [triggerBranch]
  );

  const handleLoadMoreBranch = async () => {
    if (isBranchLoading || !hasMoreBranch) return;
    const nextPage = branchPage + 1;
    setBranchPage(nextPage);
    try {
      const res = await triggerBranch({ name: currentBranchQuery, page: nextPage }).unwrap();
      setBranchList((prev) => [...prev, ...(res?.data || [])]);
      setHasMoreBranch(res?.pagination?.has_next ?? false);
    } catch {
      setHasMoreBranch(false);
    }
  };

  const onSelectBranch = (branch) => {
    setSelectedBranch(branch);
    setSelectedEmployee(null);
    setEmpList([]);
  };

  // Employee picker methods
  const openEmpPicker = () => {
    if (!selectedBranch) return;
    setEmpPickerVisible(true);
    setCurrentEmpQuery("");
    setEmpPage(1);
    setHasMoreEmp(true);
    setEmpList([]);
    triggerOnBehalfEmployees({ branch: selectedBranch.id, query: "", page: 1 })
      .unwrap()
      .then((res) => setEmpList(normalizeOnBehalfEmployees(res?.data)))
      .catch(() => setEmpList([]));
  };

  const handleSearchEmp = useCallback(
    (text) => {
      if (!selectedBranch) return;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        setCurrentEmpQuery(text);
        setEmpPage(1);
        setHasMoreEmp(true);
        setEmpList([]);
        try {
          const res = await triggerOnBehalfEmployees({
            branch: selectedBranch.id,
            query: text,
            page: 1,
          }).unwrap();
          setEmpList(normalizeOnBehalfEmployees(res?.data));
          setHasMoreEmp(res?.pagination?.has_next ?? false);
        } catch {
          setEmpList([]);
        }
      }, 300);
    },
    [triggerOnBehalfEmployees, selectedBranch]
  );

  const handleLoadMoreEmp = async () => {
    if (isEmpLoading || !hasMoreEmp || !selectedBranch) return;
    const nextPage = empPage + 1;
    setEmpPage(nextPage);
    try {
      const res = await triggerOnBehalfEmployees({
        branch: selectedBranch.id,
        query: currentEmpQuery,
        page: nextPage,
      }).unwrap();
      setEmpList((prev) => [
        ...prev,
        ...normalizeOnBehalfEmployees(res?.data),
      ]);
      setHasMoreEmp(res?.pagination?.has_next ?? false);
    } catch {
      setHasMoreEmp(false);
    }
  };

  const onSelectEmp = (emp) => {
    setSelectedEmployee(emp);
  };

  const submitForms = () => {
    if (status === null) return;
    if (status === 0 && (!selectedBranch || !selectedEmployee)) return;

    onSubmit({
      mode: status === 1 ? "self" : "onbehalf",
      selectedBranch: status === 0 ? selectedBranch : null,
      selectedEmployee: status === 0 ? selectedEmployee : null,
    });
  };

  const styles = getStyles(CustomColors, isDark);

  const RenderBranchItem = ({ options, onPress, selected, setPickerStatus }) => {
    const isSelected = selected?.value === options.value;
    return (
      <TouchableOpacity
        onPress={() => {
          onPress(options.raw);
          setPickerStatus(false);
        }}
        style={[styles.actionSheetOption, isSelected && styles.actionSheetOptionSelected]}
      >
        <Text allowFontScaling={false} style={[styles.actionSheetOptionText, isSelected && styles.actionSheetOptionTextSelected]}>
          {options.label}
        </Text>
      </TouchableOpacity>
    );
  };

  const RenderEmpItem = ({ options, onPress, selected, setPickerStatus }) => {
    const isSelected = selected?.value === options.value;
    return (
      <TouchableOpacity
        onPress={() => {
          onPress(options.raw);
          setPickerStatus(false);
        }}
        style={[styles.actionSheetOption, isSelected && styles.actionSheetOptionSelected]}
      >
        <Text allowFontScaling={false} style={[styles.actionSheetOptionText, isSelected && styles.actionSheetOptionTextSelected]}>
          {options.label}
        </Text>
      </TouchableOpacity>
    );
  };

  if (!visible || isPermissionLoading || !isPermissionChecked) {
    return null;
  }

  if (!hasOnBehalfPermission) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (typeof onClose === 'function') onClose();
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.headerRow}>
            <Text allowFontScaling={false} style={styles.title}>{title}</Text>
            {typeof onClose === 'function' && (
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeButton}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="close" size={22} color={CustomColors.textBlack || "#1e293b"} />
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.headerDivider} />

          <View style={styles.radioRow}>
            {RADIO_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={styles.radioOption}
                onPress={() => expensedatas(opt)}
              >
                <View style={[styles.radioCircle, status === opt.value && styles.radioCircleSelected]}>
                  {status === opt.value && <View style={styles.radioDot} />}
                </View>
                <Text allowFontScaling={false} style={styles.radioLabel}>{opt.display}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {showRadioBtn && (
            <>
              <Text allowFontScaling={false} style={styles.label}>Branch *</Text>
              <TouchableOpacity style={styles.inputField} onPress={openBranchPicker}>
                <Text allowFontScaling={false} style={styles.inputText}>
                  {selectedBranch ? `(${selectedBranch.code}) ${selectedBranch.name}` : "Select Branch"}
                </Text>
                <Ionicons name="chevron-down" size={20} color={CustomColors.textGray} />
              </TouchableOpacity>

              <Text allowFontScaling={false} style={styles.label}>Employee *</Text>
              <TouchableOpacity
                style={[styles.inputField, !selectedBranch && styles.inputFieldDisabled]}
                onPress={openEmpPicker}
                disabled={!selectedBranch}
              >
                <Text allowFontScaling={false} style={styles.inputText}>
                  {selectedEmployee ? (selectedEmployee.full_name || selectedEmployee.name) : "Select Employee"}
                </Text>
                <Ionicons name="chevron-down" size={20} color={CustomColors.textGray} />
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={[styles.submitButton, showDisabled && styles.submitButtonDisabled]}
            disabled={showDisabled}
            onPress={submitForms}
          >
            <Text allowFontScaling={false} style={styles.submitButtonText}>Submit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isBranchPickerVisible && (
        <CustomActionSheetPicker
          pickerStatus={isBranchPickerVisible}
          setPickerStatus={setBranchPickerVisible}
          title="Select Branch"
          optionsData={branchList.map((b) => ({
            label: `(${b.code}) ${b.name}`,
            value: b.id,
            raw: b,
          }))}
          RenderItem={RenderBranchItem}
          onPress={onSelectBranch}
          selected={{
            label: selectedBranch ? `(${selectedBranch.code}) ${selectedBranch.name}` : undefined,
            value: selectedBranch?.id,
          }}
          onSearch={handleSearchBranch}
          isLoading={isBranchLoading && branchPage === 1}
          onEndReached={handleLoadMoreBranch}
          hasMoreData={hasMoreBranch}
          isFetchingMore={isBranchLoading && branchPage > 1}
        />
      )}

      {isEmpPickerVisible && (
        <CustomActionSheetPicker
          pickerStatus={isEmpPickerVisible}
          setPickerStatus={setEmpPickerVisible}
          title="Select Employee"
          optionsData={empList.map((e) => ({
            label: e.full_name || e.name || e.employee_name,
            value: e.id || e.employeegid,
            raw: e,
          }))}
          RenderItem={RenderEmpItem}
          onPress={onSelectEmp}
          selected={{
            label: selectedEmployee?.full_name || selectedEmployee?.name,
            value: selectedEmployee?.id || selectedEmployee?.employeegid,
          }}
          onSearch={handleSearchEmp}
          isLoading={isEmpLoading && empPage === 1}
          onEndReached={handleLoadMoreEmp}
          hasMoreData={hasMoreEmp}
          isFetchingMore={isEmpLoading && empPage > 1}
        />
      )}
    </Modal>
  );
};

const getStyles = (CustomColors, isDark) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: CustomColors.overlayBlack || "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    container: {
      width: "90%",
      backgroundColor: CustomColors.backgroundWhite || "#fff",
      borderRadius: moderateScale(12),
      padding: moderateScale(20),
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
      paddingVertical: verticalScale(4),
    },
    closeButton: {
      position: "absolute",
      right: 0,
      top: verticalScale(2),
      padding: moderateScale(4),
    },
    headerDivider: {
      height: 1,
      backgroundColor: isDark ? "#334155" : "#e2e8f0",
      marginTop: verticalScale(8),
      marginBottom: verticalScale(16),
    },
    title: {
      fontSize: moderateScale(17),
      fontWeight: "700",
      textAlign: "center",
      color: CustomColors.textDark || "#1e293b",
    },
    radioRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: verticalScale(15),
      gap: horizontalScale(30),
    },
    radioOption: {
      flexDirection: "row",
      alignItems: "center",
    },
    radioCircle: {
      width: moderateScale(18),
      height: moderateScale(18),
      borderRadius: moderateScale(9),
      borderWidth: 2,
      borderColor: CustomColors.appThemeColor,
      justifyContent: "center",
      alignItems: "center",
      marginRight: horizontalScale(6),
    },
    radioCircleSelected: {
      borderColor: CustomColors.appThemeColor,
    },
    radioDot: {
      width: moderateScale(9),
      height: moderateScale(9),
      borderRadius: moderateScale(5),
      backgroundColor: CustomColors.appThemeColor,
    },
    radioLabel: {
      fontSize: moderateScale(15),
      color: CustomColors.textDark,
    },
    label: {
      fontSize: moderateScale(14),
      fontWeight: "600",
      marginTop: verticalScale(10),
      color: CustomColors.textDark,
    },
    inputField: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: CustomColors.textGray,
      borderRadius: moderateScale(8),
      paddingVertical: verticalScale(10),
      paddingHorizontal: horizontalScale(12),
      marginTop: verticalScale(6),
    },
    inputFieldDisabled: {
      opacity: 0.5,
    },
    inputText: {
      fontSize: moderateScale(14),
      color: CustomColors.textDark,
      flex: 1,
    },
    submitButton: {
      backgroundColor: CustomColors.appThemeColor,
      borderRadius: moderateScale(8),
      paddingVertical: verticalScale(12),
      alignItems: "center",
      marginTop: verticalScale(20),
    },
    submitButtonDisabled: {
      backgroundColor: CustomColors.textGray,
    },
    submitButtonText: {
      color: CustomColors.white,
      fontSize: moderateScale(15),
      fontWeight: "700",
    },
    actionSheetOption: {
      padding: 15,
      borderBottomWidth: 1,
      borderBottomColor: CustomColors.backgroundGray,
    },
    actionSheetOptionSelected: {
      backgroundColor: CustomColors.backgroundGray,
    },
    actionSheetOptionText: {
      fontSize: 16,
      color: CustomColors.textGray,
    },
    actionSheetOptionTextSelected: {
      color: CustomColors.primaryBlue,
      fontWeight: "bold",
    },
  });

export default SelfOrOnBehalfModal;