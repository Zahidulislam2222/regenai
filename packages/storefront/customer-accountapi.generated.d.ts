/* eslint-disable eslint-comments/disable-enable-pair */
/* eslint-disable eslint-comments/no-unlimited-disable */
/* eslint-disable */
import type * as CustomerAccountAPI from '@shopify/hydrogen/customer-account-api-types';

export type CustomerIdQueryVariables = CustomerAccountAPI.Exact<{
  [key: string]: never;
}>;

export type CustomerIdQuery = {
  customer: Pick<CustomerAccountAPI.Customer, 'id'>;
};

export type CustomerAddressesQueryVariables = CustomerAccountAPI.Exact<{
  first: CustomerAccountAPI.Scalars['Int']['input'];
}>;

export type CustomerAddressesQuery = {
  customer: {
    defaultAddress?: CustomerAccountAPI.Maybe<
      Pick<CustomerAccountAPI.CustomerAddress, 'id'>
    >;
    addresses: {
      nodes: Array<
        Pick<
          CustomerAccountAPI.CustomerAddress,
          | 'id'
          | 'firstName'
          | 'lastName'
          | 'company'
          | 'address1'
          | 'address2'
          | 'city'
          | 'territoryCode'
          | 'zoneCode'
          | 'zip'
          | 'phoneNumber'
          | 'formatted'
        >
      >;
      pageInfo: Pick<CustomerAccountAPI.PageInfo, 'hasNextPage'>;
    };
  };
};

export type CustomerAddressCreateMutationVariables = CustomerAccountAPI.Exact<{
  address: CustomerAccountAPI.CustomerAddressInput;
  defaultAddress?: CustomerAccountAPI.InputMaybe<
    CustomerAccountAPI.Scalars['Boolean']['input']
  >;
}>;

export type CustomerAddressCreateMutation = {
  customerAddressCreate?: CustomerAccountAPI.Maybe<{
    customerAddress?: CustomerAccountAPI.Maybe<
      Pick<CustomerAccountAPI.CustomerAddress, 'id'>
    >;
    userErrors: Array<
      Pick<
        CustomerAccountAPI.UserErrorsCustomerAddressUserErrors,
        'field' | 'message'
      >
    >;
  }>;
};

export type CustomerAddressUpdateMutationVariables = CustomerAccountAPI.Exact<{
  addressId: CustomerAccountAPI.Scalars['ID']['input'];
  address?: CustomerAccountAPI.InputMaybe<CustomerAccountAPI.CustomerAddressInput>;
  defaultAddress?: CustomerAccountAPI.InputMaybe<
    CustomerAccountAPI.Scalars['Boolean']['input']
  >;
}>;

export type CustomerAddressUpdateMutation = {
  customerAddressUpdate?: CustomerAccountAPI.Maybe<{
    customerAddress?: CustomerAccountAPI.Maybe<
      Pick<CustomerAccountAPI.CustomerAddress, 'id'>
    >;
    userErrors: Array<
      Pick<
        CustomerAccountAPI.UserErrorsCustomerAddressUserErrors,
        'field' | 'message'
      >
    >;
  }>;
};

export type CustomerAddressDeleteMutationVariables = CustomerAccountAPI.Exact<{
  addressId: CustomerAccountAPI.Scalars['ID']['input'];
}>;

export type CustomerAddressDeleteMutation = {
  customerAddressDelete?: CustomerAccountAPI.Maybe<
    Pick<
      CustomerAccountAPI.CustomerAddressDeletePayload,
      'deletedAddressId'
    > & {
      userErrors: Array<
        Pick<
          CustomerAccountAPI.UserErrorsCustomerAddressUserErrors,
          'field' | 'message'
        >
      >;
    }
  >;
};

export type CustomerExportProfileQueryVariables = CustomerAccountAPI.Exact<{
  first: CustomerAccountAPI.Scalars['Int']['input'];
}>;

export type CustomerExportProfileQuery = {
  customer: Pick<
    CustomerAccountAPI.Customer,
    'id' | 'displayName' | 'firstName' | 'lastName' | 'creationDate' | 'tags'
  > & {
    emailAddress?: CustomerAccountAPI.Maybe<
      Pick<
        CustomerAccountAPI.CustomerEmailAddress,
        'emailAddress' | 'marketingState'
      >
    >;
    phoneNumber?: CustomerAccountAPI.Maybe<
      Pick<
        CustomerAccountAPI.CustomerPhoneNumber,
        'phoneNumber' | 'marketingState'
      >
    >;
    defaultAddress?: CustomerAccountAPI.Maybe<
      Pick<CustomerAccountAPI.CustomerAddress, 'id'>
    >;
    addresses: {
      nodes: Array<
        Pick<
          CustomerAccountAPI.CustomerAddress,
          | 'id'
          | 'firstName'
          | 'lastName'
          | 'company'
          | 'address1'
          | 'address2'
          | 'city'
          | 'province'
          | 'country'
          | 'zip'
          | 'phoneNumber'
        >
      >;
      pageInfo: Pick<CustomerAccountAPI.PageInfo, 'hasNextPage'>;
    };
  };
};

export type CustomerExportOrdersQueryVariables = CustomerAccountAPI.Exact<{
  first: CustomerAccountAPI.Scalars['Int']['input'];
  after?: CustomerAccountAPI.InputMaybe<
    CustomerAccountAPI.Scalars['String']['input']
  >;
  lineItems: CustomerAccountAPI.Scalars['Int']['input'];
}>;

export type CustomerExportOrdersQuery = {
  customer: {
    orders: {
      nodes: Array<
        Pick<
          CustomerAccountAPI.Order,
          'id' | 'name' | 'processedAt' | 'financialStatus' | 'note'
        > & {
          totalPrice: Pick<
            CustomerAccountAPI.MoneyV2,
            'amount' | 'currencyCode'
          >;
          totalRefunded: Pick<
            CustomerAccountAPI.MoneyV2,
            'amount' | 'currencyCode'
          >;
          shippingAddress?: CustomerAccountAPI.Maybe<
            Pick<CustomerAccountAPI.CustomerAddress, 'formatted'>
          >;
          lineItems: {
            nodes: Array<
              Pick<CustomerAccountAPI.LineItem, 'title' | 'quantity'> & {
                price?: CustomerAccountAPI.Maybe<
                  Pick<CustomerAccountAPI.MoneyV2, 'amount' | 'currencyCode'>
                >;
              }
            >;
            pageInfo: Pick<CustomerAccountAPI.PageInfo, 'hasNextPage'>;
          };
        }
      >;
      pageInfo: Pick<CustomerAccountAPI.PageInfo, 'hasNextPage' | 'endCursor'>;
    };
  };
};

export type CustomerOrdersQueryVariables = CustomerAccountAPI.Exact<{
  first: CustomerAccountAPI.Scalars['Int']['input'];
}>;

export type CustomerOrdersQuery = {
  customer: {
    orders: {
      nodes: Array<
        Pick<
          CustomerAccountAPI.Order,
          'id' | 'name' | 'processedAt' | 'financialStatus'
        > & {
          totalPrice: Pick<
            CustomerAccountAPI.MoneyV2,
            'amount' | 'currencyCode'
          >;
        }
      >;
    };
  };
};

interface GeneratedQueryTypes {
  '#graphql\n  query CustomerId {\n    customer { id }\n  }\n': {
    return: CustomerIdQuery;
    variables: CustomerIdQueryVariables;
  };
  '#graphql\n  query CustomerAddresses($first: Int!) {\n    customer {\n      defaultAddress { id }\n      addresses(first: $first) {\n        nodes {\n          id firstName lastName company address1 address2 city territoryCode zoneCode zip phoneNumber\n          formatted\n        }\n        pageInfo { hasNextPage }\n      }\n    }\n  }\n': {
    return: CustomerAddressesQuery;
    variables: CustomerAddressesQueryVariables;
  };
  '#graphql\n  query CustomerExportProfile($first: Int!) {\n    customer {\n      id displayName firstName lastName creationDate tags\n      emailAddress { emailAddress marketingState }\n      phoneNumber { phoneNumber marketingState }\n      defaultAddress { id }\n      addresses(first: $first) {\n        nodes {\n          id firstName lastName company address1 address2 city province country zip phoneNumber\n        }\n        pageInfo { hasNextPage }\n      }\n    }\n  }\n': {
    return: CustomerExportProfileQuery;
    variables: CustomerExportProfileQueryVariables;
  };
  '#graphql\n  query CustomerExportOrders($first: Int!, $after: String, $lineItems: Int!) {\n    customer {\n      orders(first: $first, after: $after, sortKey: PROCESSED_AT, reverse: true) {\n        nodes {\n          id name processedAt financialStatus note\n          totalPrice { amount currencyCode }\n          totalRefunded { amount currencyCode }\n          shippingAddress { formatted }\n          lineItems(first: $lineItems) {\n            nodes { title quantity price { amount currencyCode } }\n            pageInfo { hasNextPage }\n          }\n        }\n        pageInfo { hasNextPage endCursor }\n      }\n    }\n  }\n': {
    return: CustomerExportOrdersQuery;
    variables: CustomerExportOrdersQueryVariables;
  };
  '#graphql\n  query CustomerOrders($first: Int!) {\n    customer {\n      orders(first: $first, sortKey: PROCESSED_AT, reverse: true) {\n        nodes {\n          id\n          name\n          processedAt\n          financialStatus\n          totalPrice {\n            amount\n            currencyCode\n          }\n        }\n      }\n    }\n  }\n': {
    return: CustomerOrdersQuery;
    variables: CustomerOrdersQueryVariables;
  };
}

interface GeneratedMutationTypes {
  '#graphql\n  mutation CustomerAddressCreate($address: CustomerAddressInput!, $defaultAddress: Boolean) {\n    customerAddressCreate(address: $address, defaultAddress: $defaultAddress) {\n      customerAddress { id }\n      userErrors { field message }\n    }\n  }\n': {
    return: CustomerAddressCreateMutation;
    variables: CustomerAddressCreateMutationVariables;
  };
  '#graphql\n  mutation CustomerAddressUpdate($addressId: ID!, $address: CustomerAddressInput, $defaultAddress: Boolean) {\n    customerAddressUpdate(addressId: $addressId, address: $address, defaultAddress: $defaultAddress) {\n      customerAddress { id }\n      userErrors { field message }\n    }\n  }\n': {
    return: CustomerAddressUpdateMutation;
    variables: CustomerAddressUpdateMutationVariables;
  };
  '#graphql\n  mutation CustomerAddressDelete($addressId: ID!) {\n    customerAddressDelete(addressId: $addressId) {\n      deletedAddressId\n      userErrors { field message }\n    }\n  }\n': {
    return: CustomerAddressDeleteMutation;
    variables: CustomerAddressDeleteMutationVariables;
  };
}

declare module '@shopify/hydrogen' {
  interface CustomerAccountQueries extends GeneratedQueryTypes {}
  interface CustomerAccountMutations extends GeneratedMutationTypes {}
}
