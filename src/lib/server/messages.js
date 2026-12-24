import { prisma } from '@/lib/prisma'

export const ENDPOINTS = {
  salesInvoice: '/api/unit4/sales-invoices',
  statusCallback: '/api/interface/unit4/invoice-status',
  debiteurAanvraag: '/api/unit4/debiteur-aanvragen',
  debiteurStatus: '/api/interface/unit4/debiteur-status',
  dynamicsOpportunity: '/api/data/v9.2/opportunities',
  dynamicsWebhook: '/api/crm/dynamics/webhook',
  docusignEnvelop: '/restapi/v2.1/accounts/{account}/envelopes',
  docusignConnect: '/api/docusign/connect',
  sharepointUpload: '/v1.0/drives/{drive}/root:/{pad}:/content',
}

export const RICHTING = {
  naarUnit4: 'Contractenportaal → Unit4', naarCp001: 'Unit4 → Contractenportaal',
  naarCrm: 'Contractenportaal → Dynamics 365', vanCrm: 'Dynamics 365 → Contractenportaal',
  naarDocusign: 'Contractenportaal → DocuSign', vanDocusign: 'DocuSign → Contractenportaal',
  naarSharepoint: 'Contractenportaal → SharePoint',
}

export const logMessage = (data) => prisma.interfaceMessage.create({ data })

export const externalId = (invoiceId) => `CP001-${invoiceId}`
export function invoiceIdFromExternal(id) {
  const match = /^CP001-(\d+)$/.exec(id ?? '')
  return match ? Number(match[1]) : null
}
