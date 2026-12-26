import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  AdminUserModel,
  AppConfigModel,
  AppealModel,
  AuditLogModel,
  BannedNidHashModel,
  BlockModel,
  ChatThreadModel,
  ConsentModel,
  DeviceModel,
  EnforcementProposalModel,
  FraudSignalModel,
  KycAttemptModel,
  KycSubmissionModel,
  LegalRequestModel,
  ListingImeiModel,
  ListingModel,
  ListingRevisionModel,
  LocationModel,
  MessageModel,
  ModerationCaseModel,
  NidDisputeModel,
  NotificationModel,
  OutboxEventModel,
  PhotoHashModel,
  ReportModel,
  SaleConfirmationModel,
  SellerFeeCreditModel,
  SellerFeeInvoiceModel,
  SessionModel,
  StolenImeiReportModel,
  StrikeModel,
  UserModel,
} from '../repositories/models/index.js';

const ALL_MODELS = [
  UserModel,
  AdminUserModel,
  DeviceModel,
  ConsentModel,
  SessionModel,
  AppConfigModel,
  KycSubmissionModel,
  KycAttemptModel,
  BannedNidHashModel,
  NidDisputeModel,
  ListingModel,
  ListingRevisionModel,
  ListingImeiModel,
  StolenImeiReportModel,
  PhotoHashModel,
  LocationModel,
  ChatThreadModel,
  MessageModel,
  BlockModel,
  ModerationCaseModel,
  ReportModel,
  StrikeModel,
  EnforcementProposalModel,
  AppealModel,
  FraudSignalModel,
  LegalRequestModel,
  SellerFeeInvoiceModel,
  SellerFeeCreditModel,
  SaleConfirmationModel,
  AuditLogModel,
  NotificationModel,
  OutboxEventModel,
];

export async function syncAllIndexes(): Promise<void> {
  for (const model of ALL_MODELS) {
    await model.syncIndexes();
    logger.info({ collection: model.collection.name }, 'Synced indexes');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  connectDatabase()
    .then(() => syncAllIndexes())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, 'Index sync failed');
      process.exit(1);
    });
}
