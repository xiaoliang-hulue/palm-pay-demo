/* 自动生成，勿手改；字段对齐 openapi.yaml。由 js/gen-mock.ps1 重建。 */
window.MOCK_DATA = {
  "accounts": [
    {
      "balance_cents": 3800,
      "uid": "u1001",
      "template_key": "u1001",
      "status": "ACTIVE",
      "name": "小李",
      "created_at": "2026-11-18 09:12:30"
    },
    {
      "balance_cents": 2150,
      "uid": "u1002",
      "template_key": "u1002",
      "status": "ACTIVE",
      "name": "小王",
      "created_at": "2026-11-19 14:05:11"
    },
    {
      "balance_cents": 7600,
      "uid": "u1003",
      "template_key": "u1003",
      "status": "ACTIVE",
      "name": "小张",
      "created_at": "2026-11-20 10:40:02"
    },
    {
      "balance_cents": 5000,
      "uid": "u1004",
      "template_key": "u1004",
      "status": "ACTIVE",
      "name": "小赵",
      "created_at": "2026-11-22 16:21:48"
    },
    {
      "balance_cents": 0,
      "uid": "u1005",
      "template_key": "u1005",
      "status": "DISABLED",
      "name": "小陈",
      "created_at": "2026-11-23 11:02:19"
    }
  ],
  "merchants": [
    {
      "name": "一食堂",
      "balance_cents": 18650,
      "status": "ACTIVE",
      "partition_id": 0,
      "merchant_id": "m001"
    },
    {
      "name": "二食堂",
      "balance_cents": 12430,
      "status": "ACTIVE",
      "partition_id": 1,
      "merchant_id": "m002"
    },
    {
      "name": "校园超市",
      "balance_cents": 23120,
      "status": "ACTIVE",
      "partition_id": 2,
      "merchant_id": "m003"
    },
    {
      "name": "咖啡吧",
      "balance_cents": 6890,
      "status": "DISABLED",
      "partition_id": 3,
      "merchant_id": "m004"
    }
  ],
  "txns": [
    {
      "txn_id": "T20261201118",
      "uid": "u1002",
      "merchant_id": "m003",
      "amount_cents": 4482,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000076e1",
      "terminal_id": "POS-03",
      "created_at": "2026-12-01 19:47:25"
    },
    {
      "txn_id": "T20261201125",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 3440,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000007de1",
      "terminal_id": "POS-02",
      "created_at": "2026-12-01 18:33:12"
    },
    {
      "txn_id": "T20261201117",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 2336,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000075e1",
      "terminal_id": "POS-01",
      "created_at": "2026-12-01 16:52:45"
    },
    {
      "txn_id": "T20261201119",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 784,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000077e1",
      "terminal_id": "POS-03",
      "created_at": "2026-12-01 16:48:16"
    },
    {
      "txn_id": "T20261201123",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3582,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000007be1",
      "terminal_id": "POS-02",
      "created_at": "2026-12-01 12:26:17"
    },
    {
      "txn_id": "T20261201120",
      "uid": "u1002",
      "merchant_id": "m004",
      "amount_cents": 507,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000078e1",
      "terminal_id": "POS-03",
      "created_at": "2026-12-01 10:03:00"
    },
    {
      "txn_id": "T20261201121",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 1523,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000079e1",
      "terminal_id": "POS-01",
      "created_at": "2026-12-01 09:12:26"
    },
    {
      "txn_id": "T20261201124",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 2086,
      "status": "REVERSED",
      "feature_md5": "9f2c0000007ce1",
      "terminal_id": "POS-03",
      "created_at": "2026-12-01 08:53:39"
    },
    {
      "txn_id": "T20261201122",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 1945,
      "status": "FAILED",
      "feature_md5": "9f2c0000007ae1",
      "terminal_id": "POS-01",
      "created_at": "2026-12-01 08:51:33"
    },
    {
      "txn_id": "T20261130111",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 4211,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000006fe1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 19:25:00"
    },
    {
      "txn_id": "T20261130112",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 2490,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000070e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-30 19:24:56"
    },
    {
      "txn_id": "T20261130110",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 4887,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000006ee1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-30 16:56:22"
    },
    {
      "txn_id": "T20261130113",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 1149,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000071e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 16:55:01"
    },
    {
      "txn_id": "T20261130109",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 4841,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000006de1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 14:36:17"
    },
    {
      "txn_id": "T20261130116",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 1923,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000074e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 12:11:46"
    },
    {
      "txn_id": "T20261130115",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 4934,
      "status": "FAILED",
      "feature_md5": "9f2c00000073e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-30 11:29:52"
    },
    {
      "txn_id": "T20261130114",
      "uid": "u1004",
      "merchant_id": "m002",
      "amount_cents": 2993,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000072e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 10:17:27"
    },
    {
      "txn_id": "T20261130108",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 2730,
      "status": "FAILED",
      "feature_md5": "9f2c0000006ce1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-30 09:32:08"
    },
    {
      "txn_id": "T20261130106",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 2700,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000006ae1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 08:45:41"
    },
    {
      "txn_id": "T20261130107",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 3059,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000006be1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-30 07:46:28"
    },
    {
      "txn_id": "T20261129099",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 1178,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000063e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-29 19:40:40"
    },
    {
      "txn_id": "T20261129102",
      "uid": "u1002",
      "merchant_id": "m004",
      "amount_cents": 4159,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000066e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-29 18:58:36"
    },
    {
      "txn_id": "T20261129105",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3647,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000069e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-29 18:40:06"
    },
    {
      "txn_id": "T20261129100",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 1573,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000064e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-29 16:32:08"
    },
    {
      "txn_id": "T20261129101",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 3523,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000065e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-29 13:30:44"
    },
    {
      "txn_id": "T20261129104",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 4226,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000068e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-29 10:09:51"
    },
    {
      "txn_id": "T20261129103",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 1973,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000067e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-29 09:06:03"
    },
    {
      "txn_id": "T20261128098",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 576,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000062e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-28 17:19:15"
    },
    {
      "txn_id": "T20261128094",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 3954,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005ee1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-28 16:17:31"
    },
    {
      "txn_id": "T20261128091",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 998,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005be1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-28 15:43:37"
    },
    {
      "txn_id": "T20261128096",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 1921,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000060e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-28 12:59:47"
    },
    {
      "txn_id": "T20261128093",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 4041,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005de1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-28 11:14:10"
    },
    {
      "txn_id": "T20261128092",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 1982,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005ce1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-28 11:10:14"
    },
    {
      "txn_id": "T20261128095",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 3844,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005fe1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-28 08:43:43"
    },
    {
      "txn_id": "T20261128097",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 1067,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000061e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-28 07:44:55"
    },
    {
      "txn_id": "T20261127086",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 4983,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000056e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-27 18:39:07"
    },
    {
      "txn_id": "T20261127089",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 2723,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000059e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-27 17:35:01"
    },
    {
      "txn_id": "T20261127088",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 2565,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000058e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-27 17:00:15"
    },
    {
      "txn_id": "T20261127085",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 570,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000055e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-27 14:43:25"
    },
    {
      "txn_id": "T20261127090",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 4488,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000005ae1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-27 14:21:27"
    },
    {
      "txn_id": "T20261127087",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 305,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000057e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-27 12:35:52"
    },
    {
      "txn_id": "T20261126078",
      "uid": "u1003",
      "merchant_id": "m004",
      "amount_cents": 4245,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004ee1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-26 18:57:58"
    },
    {
      "txn_id": "T20261126077",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 996,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004de1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-26 18:54:45"
    },
    {
      "txn_id": "T20261126081",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 4084,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000051e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-26 18:30:49"
    },
    {
      "txn_id": "T20261126082",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 730,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000052e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-26 16:37:48"
    },
    {
      "txn_id": "T20261126080",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 4581,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000050e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-26 14:28:58"
    },
    {
      "txn_id": "T20261126083",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 2740,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000053e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-26 13:12:00"
    },
    {
      "txn_id": "T20261126084",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 1301,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000054e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-26 13:07:47"
    },
    {
      "txn_id": "T20261126076",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 4597,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004ce1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-26 11:17:38"
    },
    {
      "txn_id": "T20261126079",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 4495,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004fe1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-26 09:38:33"
    },
    {
      "txn_id": "T20261125075",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3016,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004be1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-25 19:47:05"
    },
    {
      "txn_id": "T20261125073",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 2251,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000049e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-25 19:13:15"
    },
    {
      "txn_id": "T20261125067",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 940,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000043e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-25 17:56:32"
    },
    {
      "txn_id": "T20261125068",
      "uid": "u1004",
      "merchant_id": "m002",
      "amount_cents": 3732,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000044e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-25 17:56:18"
    },
    {
      "txn_id": "T20261125071",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 2177,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000047e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-25 16:41:02"
    },
    {
      "txn_id": "T20261125065",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 3363,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000041e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-25 15:29:42"
    },
    {
      "txn_id": "T20261125074",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 2286,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000004ae1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-25 15:16:48"
    },
    {
      "txn_id": "T20261125070",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 3323,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000046e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-25 13:31:27"
    },
    {
      "txn_id": "T20261125066",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 1524,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000042e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-25 11:08:03"
    },
    {
      "txn_id": "T20261125072",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 2753,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000048e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-25 09:35:24"
    },
    {
      "txn_id": "T20261125069",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 3322,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000045e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-25 08:05:53"
    },
    {
      "txn_id": "T20261124053",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 738,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000035e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-24 19:38:44"
    },
    {
      "txn_id": "T20261124060",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 823,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000003ce1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 18:55:39"
    },
    {
      "txn_id": "T20261124059",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 789,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000003be1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 18:32:52"
    },
    {
      "txn_id": "T20261124056",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3351,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000038e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 18:21:38"
    },
    {
      "txn_id": "T20261124063",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 366,
      "status": "FAILED",
      "feature_md5": "9f2c0000003fe1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 17:54:49"
    },
    {
      "txn_id": "T20261124058",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 508,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000003ae1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 17:08:34"
    },
    {
      "txn_id": "T20261124062",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 4889,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000003ee1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 16:37:45"
    },
    {
      "txn_id": "T20261124054",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 3412,
      "status": "FAILED",
      "feature_md5": "9f2c00000036e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-24 14:11:52"
    },
    {
      "txn_id": "T20261124061",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 2599,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000003de1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-24 10:09:48"
    },
    {
      "txn_id": "T20261124057",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 2612,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000039e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-24 08:57:35"
    },
    {
      "txn_id": "T20261124064",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 2863,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000040e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 07:46:39"
    },
    {
      "txn_id": "T20261124055",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 890,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000037e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-24 07:03:51"
    },
    {
      "txn_id": "T20261123050",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 1170,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000032e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-23 17:16:44"
    },
    {
      "txn_id": "T20261123046",
      "uid": "u1002",
      "merchant_id": "m003",
      "amount_cents": 2423,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002ee1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-23 17:11:11"
    },
    {
      "txn_id": "T20261123049",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 2893,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000031e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-23 16:33:52"
    },
    {
      "txn_id": "T20261123043",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3723,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002be1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-23 15:15:00"
    },
    {
      "txn_id": "T20261123045",
      "uid": "u1001",
      "merchant_id": "m004",
      "amount_cents": 531,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002de1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-23 14:17:34"
    },
    {
      "txn_id": "T20261123044",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 1522,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002ce1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-23 13:22:27"
    },
    {
      "txn_id": "T20261123051",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 4903,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000033e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-23 13:19:34"
    },
    {
      "txn_id": "T20261123052",
      "uid": "u1001",
      "merchant_id": "m004",
      "amount_cents": 4662,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000034e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-23 12:23:52"
    },
    {
      "txn_id": "T20261123047",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 3375,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002fe1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-23 11:44:07"
    },
    {
      "txn_id": "T20261123048",
      "uid": "u1003",
      "merchant_id": "m002",
      "amount_cents": 938,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000030e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-23 09:49:07"
    },
    {
      "txn_id": "T20261122041",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 4554,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000029e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-22 19:55:47"
    },
    {
      "txn_id": "T20261122040",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 1569,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000028e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-22 19:43:58"
    },
    {
      "txn_id": "T20261122035",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 1576,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000023e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-22 19:21:31"
    },
    {
      "txn_id": "T20261122037",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 4533,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000025e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-22 16:21:27"
    },
    {
      "txn_id": "T20261122034",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 788,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000022e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-22 14:24:21"
    },
    {
      "txn_id": "T20261122036",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 2159,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000024e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-22 13:57:19"
    },
    {
      "txn_id": "T20261122039",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 877,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000027e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-22 11:23:51"
    },
    {
      "txn_id": "T20261122038",
      "uid": "u1002",
      "merchant_id": "m003",
      "amount_cents": 4405,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000026e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-22 10:02:48"
    },
    {
      "txn_id": "T20261122042",
      "uid": "u1002",
      "merchant_id": "m003",
      "amount_cents": 590,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000002ae1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-22 08:30:43"
    },
    {
      "txn_id": "T20261121028",
      "uid": "u1004",
      "merchant_id": "m001",
      "amount_cents": 908,
      "status": "REVERSED",
      "feature_md5": "9f2c0000001ce1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-21 19:51:20"
    },
    {
      "txn_id": "T20261121022",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3526,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000016e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 18:12:52"
    },
    {
      "txn_id": "T20261121024",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 1214,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000018e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 16:58:18"
    },
    {
      "txn_id": "T20261121025",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 1055,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000019e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 15:33:33"
    },
    {
      "txn_id": "T20261121031",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 3513,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000001fe1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-21 14:05:08"
    },
    {
      "txn_id": "T20261121023",
      "uid": "u1001",
      "merchant_id": "m004",
      "amount_cents": 2672,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000017e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 11:40:32"
    },
    {
      "txn_id": "T20261121026",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 1992,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000001ae1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-21 10:20:51"
    },
    {
      "txn_id": "T20261121033",
      "uid": "u1004",
      "merchant_id": "m003",
      "amount_cents": 1754,
      "status": "REVERSED",
      "feature_md5": "9f2c00000021e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 10:11:18"
    },
    {
      "txn_id": "T20261121032",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 3408,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000020e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-21 08:48:37"
    },
    {
      "txn_id": "T20261121030",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3421,
      "status": "FAILED",
      "feature_md5": "9f2c0000001ee1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-21 08:40:48"
    },
    {
      "txn_id": "T20261121027",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 1706,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000001be1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-21 08:10:48"
    },
    {
      "txn_id": "T20261121029",
      "uid": "u1001",
      "merchant_id": "m001",
      "amount_cents": 1439,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000001de1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-21 07:58:52"
    },
    {
      "txn_id": "T20261120015",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 2858,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000fe1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-20 15:32:13"
    },
    {
      "txn_id": "T20261120019",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 2769,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000013e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-20 13:48:38"
    },
    {
      "txn_id": "T20261120017",
      "uid": "u1001",
      "merchant_id": "m002",
      "amount_cents": 1270,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000011e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-20 13:34:38"
    },
    {
      "txn_id": "T20261120018",
      "uid": "u1004",
      "merchant_id": "m002",
      "amount_cents": 2455,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000012e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-20 11:28:00"
    },
    {
      "txn_id": "T20261120021",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 4512,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000015e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-20 11:15:54"
    },
    {
      "txn_id": "T20261120016",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 3538,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000010e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-20 10:31:37"
    },
    {
      "txn_id": "T20261120020",
      "uid": "u1004",
      "merchant_id": "m002",
      "amount_cents": 1154,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000014e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-20 07:53:55"
    },
    {
      "txn_id": "T20261119009",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 2941,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000009e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-19 19:46:07"
    },
    {
      "txn_id": "T20261119007",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 463,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000007e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-19 18:12:59"
    },
    {
      "txn_id": "T20261119010",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3157,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000ae1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-19 18:09:36"
    },
    {
      "txn_id": "T20261119014",
      "uid": "u1002",
      "merchant_id": "m003",
      "amount_cents": 1664,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000ee1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-19 18:01:30"
    },
    {
      "txn_id": "T20261119008",
      "uid": "u1003",
      "merchant_id": "m003",
      "amount_cents": 1644,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000008e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-19 13:44:59"
    },
    {
      "txn_id": "T20261119012",
      "uid": "u1004",
      "merchant_id": "m002",
      "amount_cents": 3826,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000ce1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-19 08:59:23"
    },
    {
      "txn_id": "T20261119013",
      "uid": "u1002",
      "merchant_id": "m002",
      "amount_cents": 2212,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000de1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-19 07:26:35"
    },
    {
      "txn_id": "T20261119011",
      "uid": "u1002",
      "merchant_id": "m001",
      "amount_cents": 2211,
      "status": "SUCCESS",
      "feature_md5": "9f2c0000000be1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-19 07:09:42"
    },
    {
      "txn_id": "T20261118005",
      "uid": "u1004",
      "merchant_id": "m004",
      "amount_cents": 3553,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000005e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-18 19:55:01"
    },
    {
      "txn_id": "T20261118003",
      "uid": "u1002",
      "merchant_id": "m004",
      "amount_cents": 2540,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000003e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-18 19:12:15"
    },
    {
      "txn_id": "T20261118004",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3191,
      "status": "FAILED",
      "feature_md5": "9f2c00000004e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-18 17:40:06"
    },
    {
      "txn_id": "T20261118001",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3661,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000001e1",
      "terminal_id": "POS-03",
      "created_at": "2026-11-18 12:56:40"
    },
    {
      "txn_id": "T20261118002",
      "uid": "u1003",
      "merchant_id": "m001",
      "amount_cents": 3345,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000002e1",
      "terminal_id": "POS-02",
      "created_at": "2026-11-18 11:36:45"
    },
    {
      "txn_id": "T20261118006",
      "uid": "u1001",
      "merchant_id": "m003",
      "amount_cents": 1136,
      "status": "SUCCESS",
      "feature_md5": "9f2c00000006e1",
      "terminal_id": "POS-01",
      "created_at": "2026-11-18 11:22:50"
    }
  ]
};