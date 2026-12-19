// Fixed IDs for the sample data, so the seed can run again without creating duplicates.
// UUIDv7 layout with a fixed timestamp (2026-12-20). Never used for real data.
export const SEED = {
  demoTenant: '01a290bf-8400-7001-9761-8bfaa534dd12',
  nugegoda: '01a290bf-8400-7002-8041-f38ce321eecb',
  otherTenant: '01a290bf-8400-7003-ae07-c24658d82abc',
  kandy: '01a290bf-8400-7004-9612-90c7afa7de0d',
  users: {
    dilan: '01a290bf-8400-7005-aee7-8dd4e6caea59',
    kumari: '01a290bf-8400-7006-b6dd-d75cc7191d99',
    ruwan: '01a290bf-8400-7007-b9bb-8f0f3f13fe0a',
    nimal: '01a290bf-8400-7008-b38c-0bf9eedad830',
    sanduni: '01a290bf-8400-7009-bc24-bfb98453e168',
    ishara: '01a290bf-8400-700a-99ce-55a7b39cc337',
    tharindu: '01a290bf-8400-700b-b475-88d45b3dc5f9',
    otherOwner: '01a290bf-8400-700c-978f-43c1d426d625',
  },
  settingsItem: '01a290bf-8400-700d-88bb-20b389ec29da',
  settingsItemOther: '01a290bf-8400-700e-b850-f34a1b381443',
} as const;
