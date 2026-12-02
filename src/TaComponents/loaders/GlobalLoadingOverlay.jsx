import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  StyleSheet,
  View,
} from "react-native";
import { useSelector } from "react-redux";
import { getCustomColors } from "../../styles/CustomColors";

const NON_BLOCKING_QUERY_ENDPOINTS = new Set([
  "branchList",
  "searchBranch",
  "getEmployeeBranch",
  "employeeList",
  "departmentDetailGet",
  "EmpBranch",
  "approverList",
  "tourReasonList",
  "agingDropdown",
  "commonDropDownGet",
  "getCommonDropdown",
  "getIncidentalTravelMode",
  "cityList",
  "getDeputationCityList",
  "clientListTa",
  "onBehalfList",
  "onbeHalfDataGet",
  "getMiscReasonDropdown",
  "getConvCenterDropdown",
  "getMiscResDropdown",
  "getBusinessSegments",
  "getCcSegments",
  "getBankGstList",
  "getCCBS",
  "modeOfTravel",
  "getmodeOfTravel",
  "getAllowance",
  "getPackingTwoWheelerDropdown",
  "getDecisionDropdown",
  "getSettlementStatusDropdown",
  "getFailedTranStatusDropdown",
  "reportStatusDropdown",
  "BranchDropdown",
  "StorageLocation",
  "ActivityDropdown",
  "BranchSearch",
  "CommoditySearch",
  "MainCategory",
  "SubCategory",
  "Product",
  "ProductNameSearch",
  "SpecificationSearch",
  "UomSearch",
  "ConfigurationSearch",
  "ModelSearch",
  "MakeSearch",
  "ProductTypeSearch",
  "ProductSearch",
  "PdtClassType",
  "Uom",
  "PcaSearch",
  "bsSearch",
]);

const NON_BLOCKING_MUTATION_ENDPOINTS = new Set([
  "refreshToken",
  "pushNotification",
  "holidayCheck",
  "incidentalLogic",
  "getMiscEligibleAmount",
  "miscLogic",
  "getEligibleAmount",
  "LodgingEligibleAmt",
  "LocalConvEligibleAmt",
  "dailydeimLogic",
  "ibaEligibleAmt",
  "packingEligibleAmt",
  "getDeputationEligible",
]);

const isNonBlockingQuery = (request) => {
  const endpointName = request?.endpointName || "";
  const args = request?.originalArgs;
  const page = Number(
    args?.page ??
      args?.page_number ??
      args?.pageNo ??
      args?.pageIndex ??
      args?.page_index ??
      1
  );
  const offset = Number(args?.offset ?? args?.skip ?? 0);
  const searchText =
    args?.query ?? args?.search ?? args?.searchText ?? args?.name ?? args?.term;

  return (
    NON_BLOCKING_QUERY_ENDPOINTS.has(endpointName) ||
    /dropdown|search/i.test(endpointName) ||
    page > 1 ||
    offset > 0 ||
    (typeof searchText === "string" && searchText.trim().length > 0)
  );
};

const hasPrimaryRequest = (apiState) => {
  const queries = Object.values(apiState?.queries || {});
  const mutations = Object.values(apiState?.mutations || {});

  return (
    queries.some(
      (request) =>
        request?.status === "pending" && !isNonBlockingQuery(request)
    ) ||
    mutations.some(
      (request) =>
        request?.status === "pending" &&
        !NON_BLOCKING_MUTATION_ENDPOINTS.has(request?.endpointName)
    )
  );
};

const GlobalLoadingOverlay = () => {
  const isDark = useSelector((state) => state.theme?.isDark);
  const isLoading = useSelector(
    (state) => hasPrimaryRequest(state.api) || state.userModules?.loading
  );
  const colors = getCustomColors(isDark);

  const pulse = useRef(new Animated.Value(0)).current;
  const entrance = useRef(new Animated.Value(0)).current;
  const rippleA = useRef(new Animated.Value(0)).current;
  const rippleB = useRef(new Animated.Value(0)).current;
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;

  const [isVisible, setIsVisible] = useState(false);
  const accentColor = colors.appThemeColor || "#00a76f";

  useEffect(() => {
    const timer = setTimeout(
      () => setIsVisible(isLoading),
      isLoading ? 180 : 160
    );
    return () => clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    if (!isVisible) return undefined;

    pulse.setValue(0);
    entrance.setValue(0);
    rippleA.setValue(0);
    rippleB.setValue(0);
    dots.forEach((d) => d.setValue(0));

    const entranceAnimation = Animated.timing(entrance, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const makeRipple = (value, delay) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.loop(
          Animated.timing(value, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          })
        ),
      ]);

    const rippleAnimationA = makeRipple(rippleA, 0);
    const rippleAnimationB = makeRipple(rippleB, 800);

    const dotsAnimation = Animated.loop(
      Animated.stagger(
        140,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, {
              toValue: 1,
              duration: 280,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(d, {
              toValue: 0,
              duration: 280,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ])
        )
      )
    );

    entranceAnimation.start();
    pulseAnimation.start();
    rippleAnimationA.start();
    rippleAnimationB.start();
    dotsAnimation.start();

    return () => {
      entranceAnimation.stop();
      pulseAnimation.stop();
      rippleAnimationA.stop();
      rippleAnimationB.stop();
      dotsAnimation.stop();
    };
  }, [isVisible, pulse, entrance, rippleA, rippleB, dots]);

  if (!isVisible) return null;

  const logoScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.1],
  });

  const contentScale = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1],
  });

  const rippleStyle = (value) => ({
    opacity: value.interpolate({
      inputRange: [0, 1],
      outputRange: [0.5, 0],
    }),
    transform: [
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 2.2],
        }),
      },
    ],
  });

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {}}
    >
      <Animated.View
        style={[styles.overlay, { opacity: entrance }]}
        accessibilityRole="progressbar"
        accessibilityLabel="KVB loading"
        accessibilityViewIsModal
      >
        <Animated.View
          style={[styles.content, { transform: [{ scale: contentScale }] }]}
        >
          <View style={styles.logoWrap}>
            {/* Expanding ripple waves */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ripple,
                { borderColor: accentColor },
                rippleStyle(rippleA),
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ripple,
                { borderColor: accentColor },
                rippleStyle(rippleB),
              ]}
            />

            {/* Transparent logo with breathing pulse */}
            <Animated.Image
              source={require("../../assets/images/logo.png")}
              resizeMode="contain"
              style={[styles.logo, { transform: [{ scale: logoScale }] }]}
            />
          </View>

          {/* Bouncing dots */}
          <View style={styles.dotsRow}>
            {dots.map((d, index) => (
              <Animated.View
                key={index}
                style={[
                  styles.dot,
                  {
                    backgroundColor: accentColor,
                    opacity: d.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.35, 1],
                    }),
                    transform: [
                      {
                        translateY: d.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -6],
                        }),
                      },
                    ],
                  },
                ]}
              />
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.34)",
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoWrap: {
    width: 76,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
  },
  ripple: {
    position: "absolute",
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
  },
  logo: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 36,
    height: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
});

export default GlobalLoadingOverlay;