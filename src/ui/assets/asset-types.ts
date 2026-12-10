export interface RegisterAsset {
  assetid: string;
  assetname: string;
  assetnameRaw?: string | null;
  serialnumber: string;
  assettag: string;
  statustypeid?: string | null;
  locationid?: string | null;
  departmentId?: string | null;
  departmentCode?: string | null;
  organizationId?: string | null;
  assetcategorytypeid?: string | null;
  manufacturerid?: string | null;
  modelid?: string | null;
  supplierid?: string | null;
  specs?: string | null;
  purchaseprice?: number | null;
  warrantyMonths?: number | null;
  mobile?: boolean | null;
  requestable?: boolean | null;
  sourceDepartment?: string | null;
  categoryCode?: string | null;
  serialNo?: string | null;
  condition1?: string | null;
  condition1Raw?: string | null;
  condition2Raw?: string | null;
  condition1StatusId?: string | null;
  financeNo?: string | null;
  financeNo1?: string | null;
  financeNo2?: string | null;
  location1?: string | null;
  location1Id?: string | null;
  location2Raw?: string | null;
  reviewDate1?: string | null;
  reviewDate2Raw?: string | null;
  reviewsDate?: string | null;
  additionalData?: string | null;
  sourceRow?: number | null;
  hiddenInSource?: boolean;
  reviewDate1Ambiguous?: boolean;
  reviewDate2Ambiguous?: boolean;
  rowOrder?: string | null;
  change_date?: string | null;
  notes?: string | null;
  purchasedate?: string | null;
  warrantyExpires?: string | null;
  expectedEndOfLife?: string | null;
  remark?: string | null;
  department?: { name: string } | null;
  statusType?: { statustypename: string } | null;
  condition1Status?: { statustypename: string } | null;
  location?: { locationname: string } | null;
  location1Rel?: { locationname: string } | null;
  assetCategoryType?: {
    assetcategorytypename: string;
    code?: string | null;
  } | null;
  manufacturer?: { manufacturername: string } | null;
  model?: { modelname: string } | null;
  supplier?: { suppliername: string } | null;
}

export interface ReferenceItem {
  id: string;
  name: string;
  code?: string | null;
  color?: string | null;
}

export type AssetOperationType =
  | "assign"
  | "transfer"
  | "checkout"
  | "reserve"
  | "status"
  | "qrcode"
  | "label"
  | "delete";

export interface ActiveAssetOperation {
  asset: RegisterAsset;
  type: AssetOperationType;
}
