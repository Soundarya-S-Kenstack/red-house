<?php

// Define the API endpoint and payload
$url = "https://bulky.watzup.in/api/send/whatsapp";
$data = [
    "secret" => "YOUR_API_SECRET",
    "account" => "WHATSAPP_ACCOUNT_UNIQUE_ID",
    "recipient" => "RECIPIENT_PHONE_NUMBER",
    "type" => "text",
    "message" => "YOUR_MESSAGE"
];

// Initialize cURL session
$ch = curl_init();

// Set cURL options
curl_setopt($ch, CURLOPT_URL, $url);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);

// Execute the request
$response = curl_exec($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);

// Handle the response
if ($http_code === 200) {
    echo "Success: " . $response;
} else {
    echo "Error: HTTP Code " . $http_code . ", Response: " . $response;
}

// Close cURL session
curl_close($ch);

Send Single Chat
Send a single chat message. Requires "wa_send" API permission.

Request Body schema: multipart/form-data
required
secret
required
string
The API secret you copied from (Tools -> API Keys) page.

account
required
string
WhatsApp account you want to use for sending. You can get the account unique ID from /get/wa.accounts or in the dashboard.

recipient
required
string
Recipient mobile number or group address. Accepts WhatsApp group address or E.164 formatted number and locally formatted numbers using the country code from your profile settings. Example: E.164: +918123456789, Local: 08123456789.

type	
string
Default: "text"
Enum: "text" "media" "document"
Type of WhatsApp message.

message
required
string
Message or caption you want to send. Spintax is also supported.

priority	
number
Default: 2
If you want to send the message as priority, it will be sent immediately. 1 for yes and 2 for no.

media_file	
string <binary>
For 'media' type messages only. The media file you want to attach in the WhatsApp message. Supports jpg, png, gif, mp4, mp3, and ogg files.

media_url	
string
For 'media' type messages only. The media file URL. Must be a direct link to the media file. Supports jpg, png, gif, mp4, mp3, and ogg files.

media_type	
string
Enum: "image" "audio" "video"
For 'media' type messages only. Required if using 'media_url'. Specifies the file type of the media in the provided URL.

document_file	
string <binary>
For 'document' type messages only. The document file you want to attach in the WhatsApp message. Supports pdf, xml, xls, xlsx, doc, and docx files.

document_url	
string
For 'document' type messages only. The document file URL. Must be a direct link to the document file. Supports pdf, xml, xls, xlsx, doc, and docx files.

document_name	
string
For 'document' type with 'document_url' messages only. The document file name. Include the file extension (e.g., document.pdf).

document_type	
string
Enum: "pdf" "xml" "xls" "xlsx" "doc" "docx"
For 'document' type messages only. Required if using 'document_url'. Specifies the file type of the document in the provided URL.

shortener	
number
Shortener ID. Specify the shortener you want to use to shorten links in your message. Get the list of available shorteners from /get/shorteners.

Responses
200 Successful response
default Error response